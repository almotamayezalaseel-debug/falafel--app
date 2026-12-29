/* Android-only layout repair for native Capacitor WebView. */
(function () {
  'use strict';
  let nativeAndroid = false;
  try {
    nativeAndroid = !!(window.Capacitor &&
      window.Capacitor.isNativePlatform?.() &&
      window.Capacitor.getPlatform?.() === 'android');
  } catch (_) {}
  if (!nativeAndroid || document.getElementById('aseel-android-layout-fix')) return;

  document.documentElement.classList.add('aseel-native-android');
  const style = document.createElement('style');
  style.id = 'aseel-android-layout-fix';
  style.textContent = `
    html.aseel-native-android,
    html.aseel-native-android body {
      min-height: 100%;
      min-height: 100dvh;
      overscroll-behavior-x: none;
    }
    html.aseel-native-android body {
      padding-bottom: calc(76px + env(safe-area-inset-bottom, 0px)) !important;
    }
    html.aseel-native-android #main-header {
      position: sticky !important;
      top: 0 !important;
      z-index: 1200 !important;
      padding-top: env(safe-area-inset-top, 0px);
      transition: transform 220ms ease, opacity 180ms ease !important;
      will-change: transform;
    }
    html.aseel-native-android.aseel-chrome-hidden #main-header {
      transform: translate3d(0,-110%,0) !important;
      pointer-events: none !important;
    }
    html.aseel-native-android .bottom-nav {
      transition: transform 220ms ease, opacity 180ms ease !important;
      will-change: transform;
    }
    html.aseel-native-android.aseel-chrome-hidden .bottom-nav {
      transform: translate3d(0,110%,0) !important;
      pointer-events: none !important;
    }
    html.aseel-native-android #main-header #header-logo-img,
    html.aseel-native-android #main-header #default-logo-badge {
      width: 36px !important;
      height: 36px !important;
      flex: 0 0 36px !important;
    }
    html.aseel-native-android #app-brand-title.v43-brand-title {
      max-width: 156px !important;
      font-size: 14px !important;
      line-height: 1.3 !important;
      white-space: normal !important;
      overflow-wrap: anywhere !important;
    }
    html.aseel-native-android #brand-branch-button.v43-branch-trigger {
      max-width: 156px !important;
      overflow: hidden !important;
      text-overflow: ellipsis !important;
    }
    html.aseel-native-android .bottom-nav {
      position: fixed !important;
      left: 0 !important;
      right: 0 !important;
      bottom: 0 !important;
      height: 68px !important;
      min-height: 68px !important;
      max-height: 68px !important;
      box-sizing: border-box !important;
      padding: 0 !important;
      margin: 0 !important;
      display: flex !important;
      align-items: center !important;
      justify-content: space-around !important;
      overflow: hidden !important;
      z-index: 2000 !important;
      transform: none !important;
    }
    html.aseel-native-android .bottom-nav .nav-item {
      flex: 1 1 0 !important;
      width: auto !important;
      min-width: 0 !important;
      max-width: none !important;
      height: 100% !important;
      min-height: 60px !important;
      padding: 2px 0 !important;
      gap: 2px !important;
      font-size: 10px !important;
      line-height: 1.2 !important;
      white-space: nowrap !important;
      touch-action: manipulation;
    }
    html.aseel-native-android .bottom-nav .nav-icon-pill {
      padding: 3px 9px !important;
      font-size: 17px !important;
      line-height: 1.1 !important;
    }
    html.aseel-native-android button,
    html.aseel-native-android a,
    html.aseel-native-android input,
    html.aseel-native-android select,
    html.aseel-native-android textarea {
      touch-action: manipulation;
    }
    html.aseel-native-android #v40-restaurant-status {
      display: block !important;
    }
    /* Hide sticky chrome in the reduced software-keyboard viewport. */
    html.aseel-native-android.aseel-keyboard-open #main-header {
      transform: translate3d(0,-115%,0) !important;
      opacity: 0 !important;
      pointer-events: none !important;
    }
    html.aseel-native-android.aseel-keyboard-open .bottom-nav {
      transform: translate3d(0,115%,0) !important;
      opacity: 0 !important;
      pointer-events: none !important;
    }
  `;
  (document.head || document.documentElement).appendChild(style);

  // Keep sticky chrome away from the reduced software-keyboard viewport.
  // WebView releases report resize differently, so inspect both viewport APIs.
  const imeViewport = {
    baseline: Math.max(0, Number(window.innerHeight || document.documentElement.clientHeight) || 0),
    open: false
  };
  const imeChromeOriginals = new WeakMap();
  function applyImeChromeElement(element, hidden, offset) {
    if (!element) return;
    const style = element.style;
    if (hidden) {
      if (!imeChromeOriginals.has(element)) {
        imeChromeOriginals.set(element, {
          transform: [style.getPropertyValue('transform'), style.getPropertyPriority('transform')],
          opacity: [style.getPropertyValue('opacity'), style.getPropertyPriority('opacity')],
          pointerEvents: [style.getPropertyValue('pointer-events'), style.getPropertyPriority('pointer-events')]
        });
      }
      // Inline important styles override later scroll-bar CSS in legacy WebView.
      style.setProperty('transform', 'translate3d(0,' + offset + ',0)', 'important');
      style.setProperty('opacity', '0', 'important');
      style.setProperty('pointer-events', 'none', 'important');
      return;
    }
    const saved = imeChromeOriginals.get(element);
    if (!saved) return;
    const restore = (property, value) => {
      if (value[0]) style.setProperty(property, value[0], value[1]);
      else style.removeProperty(property);
    };
    restore('transform', saved.transform);
    restore('opacity', saved.opacity);
    restore('pointer-events', saved.pointerEvents);
    imeChromeOriginals.delete(element);
  }
  function applyImeChrome(hidden) {
    applyImeChromeElement(document.getElementById('main-header'), hidden, '-115%');
    document.querySelectorAll('.bottom-nav').forEach(element =>
      applyImeChromeElement(element, hidden, '115%'));
  }
  const imeEditable = () => {
    const el = document.activeElement;
    if (!el) return false;
    const tag = String(el.tagName || '').toLowerCase();
    return tag === 'input' || tag === 'textarea' || tag === 'select' ||
      el.isContentEditable === true;
  };
  const imeHeight = () => {
    const values = [
      Number(window.innerHeight || 0),
      Number(document.documentElement?.clientHeight || 0),
      Number(window.visualViewport?.height || 0)
    ].filter(value => Number.isFinite(value) && value > 0);
    return values.length ? Math.min(...values) : 0;
  };
  function updateKeyboardChrome() {
    const height = imeHeight();
    if (!height) return;
    if (imeViewport.baseline <= 0) imeViewport.baseline = height;
    const focused = imeEditable();
    const shrink = imeViewport.baseline - height;
    const keyboardOpen = shrink > Math.max(110, imeViewport.baseline * 0.18);
    imeViewport.open = keyboardOpen;
    document.documentElement.classList.toggle('aseel-keyboard-open', keyboardOpen);
    applyImeChrome(keyboardOpen);
    if (!keyboardOpen && !focused && height >= imeViewport.baseline - 80) {
      imeViewport.baseline = height;
    }
    window.AseelAndroidLayoutIme = Object.freeze({
      keyboardOpen,
      focused,
      baselineHeight: imeViewport.baseline,
      currentHeight: height,
      shrink
    });
  }
  window.addEventListener('resize', updateKeyboardChrome, { passive: true });
  window.visualViewport?.addEventListener('resize', updateKeyboardChrome, { passive: true });
  document.addEventListener('focusin', () => window.setTimeout(updateKeyboardChrome, 80), true);
  document.addEventListener('focusout', () => window.setTimeout(updateKeyboardChrome, 280), true);
  window.addEventListener('orientationchange', () => {
    window.setTimeout(() => {
      const height = imeHeight();
      if (height) imeViewport.baseline = height;
      updateKeyboardChrome();
    }, 450);
  }, { passive: true });
  updateKeyboardChrome();

  // Restore the original immersive scroll behavior on the customer home and menu.
  const chromeRoot = document.documentElement;
  const scrollPositions = new WeakMap();
  const rootScroller = document.scrollingElement || document.documentElement;
  scrollPositions.set(rootScroller, Math.max(0, rootScroller.scrollTop || 0));
  let chromeFrame = 0;
  function updateScrollChrome(target) {
    const activeTab = document.querySelector('.tab-section.active[id^="tab-"]')?.id || '';
    if (activeTab !== 'tab-home' && activeTab !== 'tab-menu') {
      chromeRoot.classList.remove('aseel-chrome-hidden');
      return;
    }
    const scroller = target === document ? (document.scrollingElement || document.documentElement) : target;
    if (!scroller || typeof scroller.scrollTop !== 'number') return;
    const current = Math.max(0, scroller.scrollTop);
    const previous = scrollPositions.has(scroller) ? scrollPositions.get(scroller) : current;
    scrollPositions.set(scroller, current);
    if (current <= 8) { chromeRoot.classList.remove('aseel-chrome-hidden'); return; }
    const delta = current - previous;
    if (Math.abs(delta) < 3) return;
    if (delta > 0) chromeRoot.classList.add('aseel-chrome-hidden');
    else chromeRoot.classList.remove('aseel-chrome-hidden');
  }
  document.addEventListener('scroll', event => {
    if (chromeFrame) return;
    chromeFrame = requestAnimationFrame(() => { chromeFrame = 0; updateScrollChrome(event.target); });
  }, true);
  window.addEventListener('resize', () => {
    if ((document.scrollingElement?.scrollTop || 0) <= 8) chromeRoot.classList.remove('aseel-chrome-hidden');
  }, { passive: true });
  window.AseelAndroidScrollChrome = Object.freeze({ enabled: true, threshold: 3, topRestore: 8 });

  // Older test builds could store bare root-level photo paths in local device data.
  // The APK now keeps one canonical copy under assets/, so transparently remap those paths.
  const legacyAssetPaths = {
    'brand-flame-original.png':'assets/originals/brand-flame-original.png',
    'assistant-robot-gold.png':'assets/originals/assistant-robot-gold.png',
    'restaurant-cart-original.jpg':'assets/originals/restaurant-cart-original.jpg',
    'restaurant-cart-customer.webp':'assets/originals/restaurant-cart-customer.webp',
    'splash-chef-visual.webp':'assets/originals/splash-chef-visual.webp',
    'ramadan-menu-emerald-gold.webp':'assets/ramadan/ramadan-menu-emerald-gold.webp',
    'falafel-plate-green.jpg':'assets/menu-v53/falafel-plate-green.jpg',
    'falafel-plate-pita.jpg':'assets/menu-v53/falafel-plate-pita.jpg',
    'falafel-sandwich-board.jpg':'assets/menu-v53/falafel-sandwich-board.jpg',
    'falafel-sandwich-classic.jpg':'assets/menu-v53/falafel-sandwich-classic.jpg',
    'falafel-sandwich-egg.jpg':'assets/menu-v53/falafel-sandwich-egg.jpg',
    'falafel-sandwich-handheld.jpg':'assets/menu-v53/falafel-sandwich-handheld.jpg',
    'potato-fries.jpg':'assets/menu-v53/potato-fries.jpg',
    'potato-sandwich.jpg':'assets/menu-v53/potato-sandwich.jpg',
    'potato-chips.jpg':'assets/menu-v53/potato-chips.jpg',
    'sauces-set.jpg':'assets/menu-v53/sauces-set.jpg',
    'tea-glass.jpg':'assets/menu-v53/tea-glass.jpg',
    'samosa.webp':'assets/menu-v54-9/samosa.webp',
    'salad.webp':'assets/menu-v54-9/salad.webp',
    'fruit-juice.webp':'assets/menu-v54-9/fruit-juice.webp',
    'lemonade.webp':'assets/menu-v54-9/lemonade.webp',
    'addons-sauces.webp':'assets/originals/addons-sauces.webp',
    'plate-chips-falafel.webp':'assets/originals/plate-chips-falafel.webp',
    '09027aed180d67e0.jpg':'assets/embedded/09027aed180d67e0.jpg',
    '275b476a0c3f1732.jpg':'assets/embedded/275b476a0c3f1732.jpg',
    '48225d8f66a836a4.jpg':'assets/embedded/48225d8f66a836a4.jpg',
    '523ffb1ff920aefa.jpg':'assets/embedded/523ffb1ff920aefa.jpg',
    '57704030fc63e38e.jpg':'assets/embedded/57704030fc63e38e.jpg',
    '7514c60806afdc53.png':'assets/embedded/7514c60806afdc53.png',
    '97740b1f7f48514e.jpg':'assets/embedded/97740b1f7f48514e.jpg',
    '9ca59a70d2f4b28e.jpg':'assets/embedded/9ca59a70d2f4b28e.jpg',
    'af2148418e28551e.jpg':'assets/embedded/af2148418e28551e.jpg',
    'bfcdef6aceb382e3.jpg':'assets/embedded/bfcdef6aceb382e3.jpg',
    'f9918d8a6ed7c54f.jpg':'assets/embedded/f9918d8a6ed7c54f.jpg'
  };
  document.addEventListener('error', (event) => {
    const image = event.target;
    if (!image || image.tagName !== 'IMG' || image.dataset.aseelLegacyPathFixed) return;
    try {
      const basename = new URL(image.src, window.location.href).pathname.split('/').pop();
      const canonical = legacyAssetPaths[basename];
      if (canonical) {
        image.dataset.aseelLegacyPathFixed = '1';
        image.src = canonical;
      }
    } catch (_) {}
  }, true);

  // The native package has no browser-install step. Prevent the old web shortcut
  // helper from sitting over the customer screen.
  const installHelp = document.getElementById('v52-install-help');
  if (installHelp) installHelp.remove();

  window.AseelAndroidLayout = Object.freeze({
    version: '55.16.0',
    applied: true,
    bottomNavigationHeight: 68,
    usesNativeSystemInsets: true
  });
})();
