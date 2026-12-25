/* Android-only tap-safe navigation and back recovery.
   Replaces the legacy nested switchTab wrappers only inside the native APK.
   All renders are deferred until after the touch/click event has returned. */
(function installAseelAndroidSafeInteractions(root, doc) {
  'use strict';
  if (!root || !doc) return;

  let nativeAndroid = false;
  try {
    nativeAndroid = !!(root.Capacitor &&
      root.Capacitor.isNativePlatform?.() &&
      root.Capacitor.getPlatform?.() === 'android');
  } catch (_) {}
  if (!nativeAndroid || root.__ASEEL_ANDROID_SAFE_INTERACTIONS__?.installed) return;

  const HOME = 'home';
  const state = {
    installed: true,
    version: '55.16.0',
    currentTab: 'home',
    routeStack: [],
    renderToken: 0,
    navigationCount: 0,
    backCount: 0,
    lastError: '',
    lastAction: 'installed',
    bottomNavOnBody: false,
    bottomNavZIndex: ''
  };
  const OVERLAYS = [
    '#privacy-policy-modal', '#v29-social-overlay', '#v37-owner-modal', '#v41-reset-modal',
    '#v43-branch-picker', '#v45-owner-overlay', '#v45-settings-overlay',
    '#v45-auth-recovery-overlay', '#v52-redemption-modal', '#cart-calculator-modal',
    '#exit-app-modal', '#logout-confirm-modal', '#owner-logout-modal',
    '#notifications-modal', '#notif-modal', '#v43-extra-join-modal', '#v22-item-modal'
  ];

  function liftBottomNavigation() {
    try {
      const nav = doc.querySelector('.bottom-nav');
      if (!nav || !doc.body) return false;
      // The old wrapper could place the fixed bar inside a lower stacking context.
      // Reparent only the existing bar so page images cannot sit above its touch area.
      if (nav.parentElement !== doc.body) doc.body.appendChild(nav);
      nav.style.setProperty('position', 'fixed', 'important');
      nav.style.setProperty('left', '0', 'important');
      nav.style.setProperty('right', '0', 'important');
      nav.style.setProperty('bottom', '0', 'important');
      nav.style.setProperty('z-index', '2000', 'important');
      nav.style.setProperty('pointer-events', 'auto', 'important');
      nav.querySelectorAll('button, a, [role="button"]').forEach((control) => {
        control.style.setProperty('pointer-events', 'auto', 'important');
        control.style.setProperty('position', 'relative', 'important');
        control.style.setProperty('z-index', '1', 'important');
      });
      state.bottomNavOnBody = nav.parentElement === doc.body;
      state.bottomNavZIndex = root.getComputedStyle(nav).zIndex;
      return state.bottomNavOnBody;
    } catch (error) {
      state.lastError = 'bottom-nav-layer: ' + String(error?.message || error);
      return false;
    }
  }

  function normalize(tab) {
    const value = String(tab || '').trim();
    if (value === 'why-us') return 'about';
    return value;
  }

  function activeTab() {
    const active = doc.querySelector('.tab-section.active[id^="tab-"]');
    return active?.id ? active.id.slice(4) : state.currentTab || HOME;
  }

  function hasOwnerAccess() {
    try {
      return root.v45IsCloudOwner?.() === true &&
        root.v21OwnerIsVerified?.() === true;
    } catch (_) {
      return false;
    }
  }

  function closeSidebar() {
    try {
      doc.getElementById('sidebar')?.classList.remove('open');
      doc.getElementById('sidebar-backdrop')?.classList.remove('open');
    } catch (_) {}
  }

  function callSafely(name) {
    try {
      const fn = root[name];
      if (typeof fn === 'function') fn.call(root);
    } catch (error) {
      state.lastError = name + ': ' + String(error?.message || error);
    }
  }

  function scheduleRender(tab) {
    const token = ++state.renderToken;
    root.setTimeout(() => {
      if (token !== state.renderToken || activeTab() !== tab) return;
      try {
        switch (tab) {
          case 'home':
            callSafely('renderHomeItems');
            break;
          case 'menu':
            callSafely('renderMenu');
            break;
          case 'cart':
            callSafely('updateCartDisplay');
            break;
          case 'orders':
            callSafely('renderUserOrders');
            if (root.navigator?.onLine) {
              root.setTimeout(() => callSafely('refreshCustomerOrderStatusesV21'), 80);
            }
            break;
          case 'owner-dashboard':
            callSafely('renderOwnerDashboard');
            root.setTimeout(() => {
              if (activeTab() !== 'owner-dashboard' || !hasOwnerAccess()) return;
              callSafely('addOwnerCustomerPanel');
              callSafely('v29RenderOwnerCustomers');
              callSafely('v30RenderOwnerNotices');
            }, 80);
            break;
          case 'updates':
            callSafely('renderUpdatesTab');
            break;
          default:
            break;
        }
      } catch (error) {
        state.lastError = 'render:' + tab + ': ' + String(error?.message || error);
      }
    }, 0);
  }

  function safeSwitchTab(requestedTab, options) {
    const opts = options || {};
    let tab = normalize(requestedTab);
    if (!tab) return false;

    if (tab === 'owner-dashboard' && !hasOwnerAccess()) {
      tab = 'auth';
      state.lastAction = 'owner-route-rejected';
    }

    const target = doc.getElementById('tab-' + tab);
    if (!target) {
      state.lastError = 'Unknown tab: ' + tab;
      return false;
    }

    const before = activeTab();
    if (before === tab && !opts.force) {
      closeSidebar();
      return true;
    }

    if (before !== tab && opts.record !== false) {
      state.routeStack.push(before);
      if (state.routeStack.length > 20) state.routeStack.shift();
    }

    try {
      doc.querySelectorAll('.tab-section').forEach((section) => {
        section.classList.toggle('active', section === target);
      });
      doc.querySelectorAll('.nav-item').forEach((item) => {
        item.classList.toggle('active', item.id === 'bnav-' + tab);
      });
      closeSidebar();
      doc.body?.classList.toggle('extra20-chat-mode', tab === 'chat');
      doc.getElementById('tab-chat')?.classList.toggle('extra20-chat-open', tab === 'chat');
      state.currentTab = tab;
      state.navigationCount += 1;
      state.lastAction = 'route:' + before + '->' + tab;
      try {
        root.scrollTo(0, 0);
      } catch (_) {}
      if (tab === 'chat') {
        root.setTimeout(() => {
          if (activeTab() === 'chat') {
            try { doc.getElementById('bot-input')?.focus({ preventScroll: true }); } catch (_) {}
          }
        }, 80);
      }
      root.dispatchEvent(new root.CustomEvent('aseel:android-safe-tab-changed', {
        detail: { from: before, to: tab, version: state.version }
      }));
      scheduleRender(tab);
      return true;
    } catch (error) {
      state.lastError = 'navigation: ' + String(error?.message || error);
      return false;
    }
  }

  function handleNativeNavigationClick(event) {
    const button = event.target?.closest?.('.bottom-nav .nav-item[id^="bnav-"]');
    if (!button) return;
    const tab = button.id.slice(5);
    if (!tab || !doc.getElementById('tab-' + tab)) return;
    // Android WebView occasionally misses legacy inline onclick routing after the
    // fixed navigation bar is re-parented. Route the real touch-generated click here.
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    safeSwitchTab(tab);
  }

  function visibleOverlayOrDrawer() {
    if (doc.getElementById('sidebar')?.classList.contains('open') ||
        doc.getElementById('sidebar-backdrop')?.classList.contains('open')) return true;

    for (const selector of OVERLAYS) {
      const element = doc.querySelector(selector);
      if (!element || element.hidden || element.classList.contains('hidden') ||
          element.getAttribute('aria-hidden') === 'true') continue;
      const style = root.getComputedStyle?.(element);
      if (!style || (style.display !== 'none' && style.visibility !== 'hidden' && style.opacity !== '0')) {
        return true;
      }
    }

    const dialogs = doc.querySelectorAll('[role="dialog"], [aria-modal="true"]');
    for (const element of dialogs) {
      if (element.id === 'exit-app-modal' || element.hidden ||
          element.classList.contains('hidden') || element.getAttribute('aria-hidden') === 'true') continue;
      const style = root.getComputedStyle?.(element);
      const zIndex = Number.parseInt(style?.zIndex || '0', 10) || 0;
      if (style && style.display !== 'none' && style.visibility !== 'hidden' &&
          (style.position === 'fixed' || (style.position === 'absolute' && zIndex >= 1000))) return true;
    }
    return false;
  }

  function safeBack() {
    state.backCount += 1;
    if (visibleOverlayOrDrawer()) {
      const backState = root.__ASEEL_APP_BACK_NAV__;
      if (typeof backState?.goBack === 'function') {
        try { return backState.goBack(); } catch (error) {
          state.lastError = 'overlay-back: ' + String(error?.message || error);
        }
      }
      closeSidebar();
      const exit = doc.getElementById('exit-app-modal');
      if (exit && !exit.classList.contains('hidden')) exit.classList.add('hidden');
      return true;
    }

    const current = activeTab();
    if (current !== HOME) {
      const previous = state.routeStack.pop() || HOME;
      return safeSwitchTab(previous, { record: false });
    }

    const backState = root.__ASEEL_APP_BACK_NAV__;
    if (typeof backState?.goBack === 'function') {
      try { return backState.goBack(); } catch (error) {
        state.lastError = 'home-back: ' + String(error?.message || error);
      }
    }
    const exit = doc.getElementById('exit-app-modal');
    if (exit) {
      exit.classList.remove('hidden');
      return true;
    }
    return false;
  }

  function onBackEvent(event) {
    if (event?.type === 'aseel:android-back' || event?.type === 'popstate') {
      try { event.preventDefault?.(); } catch (_) {}
      try { event.stopImmediatePropagation?.(); } catch (_) {}
      safeBack();
    }
  }

  liftBottomNavigation();

  // Override the long chain of legacy navigation wrappers for the Android APK only.
  root.switchTab = safeSwitchTab;
  root.navTo = function (tab) {
    closeSidebar();
    return safeSwitchTab(tab);
  };
  root.v27GoBack = safeBack;
  try { switchTab = safeSwitchTab; } catch (_) {}
  try { navTo = root.navTo; } catch (_) {}

  doc.addEventListener('click', handleNativeNavigationClick, true);
  root.addEventListener('aseel:android-back', onBackEvent, true);
  root.addEventListener('popstate', onBackEvent, true);

  state.currentTab = activeTab();
  root.__ASEEL_ANDROID_SAFE_INTERACTIONS__ = state;
  root.AseelAndroidSafeInteractions = Object.freeze({
    version: state.version,
    switchTab: safeSwitchTab,
    goBack: safeBack,
    getState: () => ({
      currentTab: activeTab(),
      navigationCount: state.navigationCount,
      backCount: state.backCount,
      routeDepth: state.routeStack.length,
      lastError: state.lastError,
      lastAction: state.lastAction
    })
  });
  state.lastAction = 'installed';
})(typeof window !== 'undefined' ? window : null,
   typeof document !== 'undefined' ? document : null);
