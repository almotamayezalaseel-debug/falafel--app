/* R8.3 Preview recovery — unified browser/Android back handling.
   Installs after the legacy switchTab wrappers. No network or database access. */
(function installAseelBackNavigation(root, doc) {
  'use strict';
  if (!root || !doc || root.__ASEEL_APP_BACK_NAV__?.installed) return;

  const state = root.__ASEEL_APP_BACK_NAV__ = {
    version: '1.3.0-positioned-overlay-back', installed: true, currentTab: 'home',
    eventCount: 0, lastAction: '', lastError: '',
    stayInApp: null, confirmLeaveApp: null, goBack: null
  };
  const HOME = 'home';
  let handlingPop = false;
  let confirmedLeavePending = false;
  let leaveResetTimer = null;
  let routeStack = [];
  let wrappedSwitch = null;
  let originalSwitch = null;

  function activeTab() {
    const active = doc.querySelector('.tab-section.active[id^="tab-"]');
    return active?.id ? active.id.slice(4) : state.currentTab || HOME;
  }
  function normalizeTab(tab) {
    const value = String(tab || '').trim();
    return value === 'why-us' ? 'about' : value;
  }
  function hidden(el) {
    if (!el || !el.isConnected) return true;
    if (el.hidden || el.classList?.contains('hidden') || el.getAttribute?.('aria-hidden') === 'true') return true;
    const style = root.getComputedStyle ? root.getComputedStyle(el) : null;
    return !!(style && (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0'));
  }
  function sidebarOpen() {
    return !!(doc.getElementById('sidebar')?.classList.contains('open') ||
      doc.getElementById('sidebar-backdrop')?.classList.contains('open'));
  }
  function closeSidebar() {
    try {
      if (typeof root.closeSidebar === 'function') root.closeSidebar();
      else {
        doc.getElementById('sidebar')?.classList.remove('open');
        doc.getElementById('sidebar-backdrop')?.classList.remove('open');
      }
      state.lastAction = 'sidebar-closed';
      return true;
    } catch (error) {
      state.lastError = String(error?.message || error);
      return false;
    }
  }
  const KNOWN_OVERLAYS = [
    '#privacy-policy-modal', '#v29-social-overlay', '#v37-owner-modal', '#v41-reset-modal',
    '#v43-branch-picker', '#v45-owner-overlay', '#v45-settings-overlay',
    '#v45-auth-recovery-overlay', '#v52-redemption-modal', '#cart-calculator-modal',
    '#exit-app-modal', '#logout-confirm-modal', '#owner-logout-modal',
    '#notifications-modal', '#notif-modal', '#v43-extra-join-modal',
    '#v56-passkey-prompt', '#v545-release-education', '#v56-owner-mfa-dialog'
  ];
  function visibleOverlays() {
    const found = new Set();
    for (const selector of KNOWN_OVERLAYS) {
      try { const el = doc.querySelector(selector); if (el && !hidden(el)) found.add(el); } catch (_) {}
    }
    try {
      doc.querySelectorAll('[role="dialog"], [aria-modal="true"]').forEach(el => {
        if (hidden(el) || el.id === 'exit-app-modal') return;
        const style = root.getComputedStyle ? root.getComputedStyle(el) : null;
        const position = style?.position || '';
        const zIndex = Number.parseInt(style?.zIndex || '0', 10) || 0;
        // Some inline checkout information sections incorrectly carry role="dialog".
        // Only a positioned overlay should intercept Android/browser Back.
        const positionedOverlay = position === 'fixed' || (position === 'absolute' && zIndex >= 1000);
        if (positionedOverlay) found.add(el);
      });
    } catch (_) {}
    return [...found].sort((a, b) => {
      const za = Number.parseInt(root.getComputedStyle?.(a)?.zIndex || '0', 10) || 0;
      const zb = Number.parseInt(root.getComputedStyle?.(b)?.zIndex || '0', 10) || 0;
      return zb - za;
    });
  }
  function closeOverlay(el) {
    if (!el) return false;
    try {
      if (el.id === 'privacy-policy-modal' && typeof root.closePrivacyPolicyV21 === 'function') {
        root.closePrivacyPolicyV21();
      } else if (el.id === 'v29-social-overlay' && typeof root.v29CloseFollow === 'function') {
        root.v29CloseFollow();
      } else if (el.id === 'v37-owner-modal') {
        const close = el.querySelector('#v37-owner-close');
        if (close) close.click(); else el.style.display = 'none';
      } else if (el.id === 'v41-reset-modal') {
        const close = el.querySelector('#v41-reset-close');
        if (close) close.click(); else el.style.display = 'none';
      } else if (el.id === 'v43-branch-picker') {
        el.hidden = true;
      } else if (el.id === 'v45-auth-recovery-overlay') {
        el.style.display = 'none';
      } else if (el.id === 'v52-redemption-modal') {
        const close = el.querySelector('#v52-redemption-close, #v52-redemption-cancel');
        if (close) close.click(); else el.remove();
      } else if (el.id === 'v45-owner-overlay') {
        const close = el.querySelector('#v45-owner-close');
        if (close) close.click(); else el.style.display = 'none';
      } else if (el.id === 'v45-settings-overlay') {
        const close = el.querySelector('#v45-settings-close, [aria-label*="إغلاق"], [aria-label*="Close"]');
        if (close) close.click(); else el.style.display = 'none';
      } else if (el.id === 'v56-passkey-prompt') {
        const later = el.querySelector('#v56-passkey-later');
        if (later) later.click(); else el.remove();
      } else if (el.id === 'v545-release-education') {
        const close = el.querySelector('[data-close]');
        if (close) close.click(); else el.remove();
      } else if (el.id === 'v56-owner-mfa-dialog') {
        const cancel = el.querySelector('#v56-owner-mfa-cancel');
        if (cancel) cancel.click(); else el.remove();
      } else if (el.id === 'exit-app-modal') {
        state.stayInApp();
      } else {
        const candidates = el.querySelectorAll('button, [role="button"], a');
        const closeButton = [...candidates].find(btn => {
          const label = String(btn.getAttribute('aria-label') || '').toLowerCase();
          const txt = String(btn.textContent || '').trim().toLowerCase();
          const onclick = String(btn.getAttribute('onclick') || '').toLowerCase();
          return /close|إغلاق|اغلاق|رجوع/.test(label) || /^(×|x|✕|إغلاق|اغلاق|close)$/.test(txt) || /close|dismiss|hide/.test(onclick);
        });
        if (closeButton) closeButton.click();
        else {
          el.dispatchEvent(new root.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
          if (!hidden(el)) {
            // For simple, dynamically-created overlay containers only. Complex dialogs
            // with close actions are handled above so their cleanup logic still runs.
            if (el.id === 'cart-calculator-modal') el.classList.add('hidden');
            else if (el.id === 'v43-extra-join-modal') el.remove();
            else return false;
          }
        }
      }
      state.lastAction = 'overlay-closed:' + (el.id || 'dialog');
      return true;
    } catch (error) {
      state.lastError = String(error?.message || error);
      return false;
    }
  }
  function closeTopLayer() {
    if (sidebarOpen()) return closeSidebar();
    const overlays = visibleOverlays();
    if (overlays.length) return closeOverlay(overlays[0]);
    return false;
  }
  function currentUrl() {
    return root.location.pathname + root.location.search + root.location.hash;
  }
  function stateFor(tab) {
    const current = root.history.state && typeof root.history.state === 'object' ? root.history.state : {};
    return { ...current, __aseelAppBack: true, aseelTab: normalizeTab(tab) };
  }
  function pushGuard(tab) {
    try {
      root.history.pushState(stateFor(tab || activeTab()), '', currentUrl());
      return true;
    } catch (error) {
      state.lastError = String(error?.message || error);
      return false;
    }
  }
  function routeTo(tab, push) {
    tab = normalizeTab(tab);
    if (!tab) return false;
    const before = activeTab();
    if (typeof originalSwitch !== 'function') return false;
    try {
      handlingPop = !push;
      originalSwitch(tab);
      const after = activeTab();
      state.currentTab = after;
      if (push && after !== before) {
        routeStack.push(before);
        pushGuard(after);
      }
      state.lastAction = 'route:' + before + '->' + after;
      return after !== before;
    } catch (error) {
      state.lastError = String(error?.message || error);
      return false;
    } finally {
      handlingPop = false;
    }
  }
  function showExitPrompt() {
    const modal = doc.getElementById('exit-app-modal');
    if (!modal) return false;
    modal.classList.remove('hidden');
    state.lastAction = 'exit-prompt-shown';
    return true;
  }
  function stayInApp() {
    const modal = doc.getElementById('exit-app-modal');
    if (modal) modal.classList.add('hidden');
    const tab = activeTab();
    const s = root.history.state;
    if (!s || s.__aseelAppBack !== true || s.aseelTab !== tab) pushGuard(tab);
    state.lastAction = 'stay-in-app';
    return true;
  }
  function confirmLeaveApp() {
    const modal = doc.getElementById('exit-app-modal');
    if (modal) modal.classList.add('hidden');
    state.lastAction = 'leave-confirmed';

    // Native Android must finish only after the customer explicitly confirms.
    // The device Back key itself is intercepted and never closes the Activity silently.
    try {
      const cap = root.Capacitor;
      const exitPlugin = cap && typeof cap.registerPlugin === 'function'
        ? cap.registerPlugin('AppExit')
        : (cap && cap.Plugins ? cap.Plugins.AppExit : null);
      if (cap && cap.isNativePlatform?.() && cap.getPlatform?.() === 'android' &&
          exitPlugin && typeof exitPlugin.exitApp === 'function') {
        Promise.resolve(exitPlugin.exitApp()).catch((error) => {
          state.lastError = String(error?.message || error || 'android_exit_failed');
          showExitPrompt();
        });
        return true;
      }
    } catch (error) {
      state.lastError = String(error?.message || error || 'android_exit_unavailable');
      showExitPrompt();
      return false;
    }

    confirmedLeavePending = true;
    if (leaveResetTimer) root.clearTimeout(leaveResetTimer);
    leaveResetTimer = root.setTimeout(() => { confirmedLeavePending = false; leaveResetTimer = null; }, 2500);
    try { root.history.back(); } catch (_) { confirmedLeavePending = false; routeTo(HOME, false); }
    return true;
  }
  function goBack() {
    state.eventCount += 1;
    if (closeTopLayer()) {
      // The browser already consumed a history entry when handling hardware back;
      // for the visible button, preserve the current route entry explicitly.
      if (!handlingPop) pushGuard(activeTab());
      return true;
    }
    const tab = activeTab();
    if (tab !== HOME) {
      if (root.history.state?.__aseelAppBack === true) {
        root.history.back();
      } else if (routeStack.length) {
        routeTo(routeStack.pop(), false);
      } else {
        routeTo(HOME, false);
      }
      return true;
    }
    return showExitPrompt();
  }
  function onPopState(event) {
    state.eventCount += 1;
    if (confirmedLeavePending) {
      confirmedLeavePending = false;
      if (leaveResetTimer) root.clearTimeout(leaveResetTimer);
      leaveResetTimer = null;
      state.lastAction = 'leave-history-consumed';
      return;
    }
    if (closeTopLayer()) {
      pushGuard(activeTab());
      return;
    }
    const current = activeTab();
    const target = event?.state?.__aseelAppBack === true ? normalizeTab(event.state.aseelTab) : '';
    if (target && target !== current) {
      if (routeStack.length) routeStack.pop();
      routeTo(target, false);
      return;
    }
    if (current !== HOME) {
      const previous = routeStack.pop() || HOME;
      routeTo(previous, false);
      return;
    }
    showExitPrompt();
    pushGuard(HOME);
  }
  // UI back buttons were removed by owner request. Keep only hardware/browser back handling.
  function scanBackButtons() {}
  function install() {
    originalSwitch = typeof root.switchTab === 'function' ? root.switchTab : null;
    if (originalSwitch && !originalSwitch.__aseelBackWrapped) {
      wrappedSwitch = function(tab) {
        const before = activeTab();
        const result = originalSwitch.apply(this, arguments);
        const after = activeTab();
        state.currentTab = after;
        if (!handlingPop && after !== before) {
          routeStack.push(before);
          pushGuard(after);
        }
        return result;
      };
      wrappedSwitch.__aseelBackWrapped = true;
      root.switchTab = wrappedSwitch;
      try { switchTab = wrappedSwitch; } catch (_) {}
    }
    // Expose the same state machine for compatibility; navigation uses the device/browser Back action.
    root.v27GoBack = goBack;
    root.stayInApp = stayInApp;
    root.confirmLeaveApp = confirmLeaveApp;
    state.stayInApp = stayInApp;
    state.confirmLeaveApp = confirmLeaveApp;
    state.goBack = goBack;
    state.currentTab = activeTab();
    const st = root.history.state;
    if (!st || st.__aseelAppBack !== true) pushGuard(state.currentTab);
    // No in-page back buttons are created; avoid a permanent subtree observer.
    // Hardware/browser Back is the single navigation path, with HOME fallback.
    // The Android APK installs its own non-blocking router after this script.
    // Do not let this legacy listener process the same back event a second time.
    root.addEventListener('popstate', (event) => {
      if (root.__ASEEL_ANDROID_SAFE_INTERACTIONS__?.installed) return;
      onPopState(event);
    });
    root.addEventListener('aseel:android-back', () => {
      if (root.__ASEEL_ANDROID_SAFE_INTERACTIONS__?.installed) return;
      goBack();
    });
    state.status = 'installed';
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', install, { once: true });
  else install();
})(typeof window !== 'undefined' ? window : globalThis, typeof document !== 'undefined' ? document : null);
