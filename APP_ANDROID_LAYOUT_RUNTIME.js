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
  `;
  (document.head || document.documentElement).appendChild(style);

  // The native package has no browser-install step. Prevent the old web shortcut
  // helper from sitting over the customer screen.
  const installHelp = document.getElementById('v52-install-help');
  if (installHelp) installHelp.remove();

  window.AseelAndroidLayout = Object.freeze({
    version: '55.12.0',
    applied: true,
    bottomNavigationHeight: 68,
    usesNativeSystemInsets: true
  });
})();
