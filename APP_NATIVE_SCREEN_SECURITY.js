(function () {
  'use strict';
  const STORAGE_KEY = 'aseel_native_screen_secure_v1';
  const cap = window.Capacitor;
  const isAndroidNative = !!(
    cap &&
    typeof cap.isNativePlatform === 'function' &&
    cap.isNativePlatform() &&
    typeof cap.getPlatform === 'function' &&
    cap.getPlatform() === 'android'
  );

  let plugin = null;
  try {
    if (isAndroidNative && typeof cap.registerPlugin === 'function') {
      plugin = cap.registerPlugin('ScreenSecurity');
    }
  } catch (error) {
    console.warn('[AseelScreenSecurity] Native plugin registration failed.', error);
  }

  const byId = (id) => document.getElementById(id);

  function paint(button, enabled, status) {
    if (!button) return;
    button.dataset.enabled = enabled ? '1' : '0';
    button.setAttribute('aria-checked', enabled ? 'true' : 'false');
    button.style.background = enabled ? '#075985' : '#1f2937';
    const state = byId('aseel-native-screen-secure-state');
    if (state) state.textContent = enabled ? 'مفعّلة' : 'متوقفة';
    const message = byId('aseel-native-screen-secure-status');
    if (message && status) message.textContent = status;
  }

  async function readNativeStatus() {
    if (!plugin) return false;
    const result = await plugin.getStatus();
    return result?.enabled === true;
  }

  async function applySavedState() {
    if (!plugin) return;
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === null) return;
    await plugin.setEnabled({ enabled: saved === '1' });
  }

  async function refreshButton() {
    const button = byId('aseel-native-screen-secure-toggle');
    if (!button) return;

    if (!isAndroidNative || !plugin) {
      button.disabled = true;
      button.setAttribute('aria-disabled', 'true');
      paint(button, false, 'ميزة منع لقطات الشاشة تعمل في تطبيق Android الأصلي بصيغة APK فقط، ولا تعمل من Chrome أو اختصار الشاشة الرئيسية.');
      return;
    }

    button.disabled = true;
    button.setAttribute('aria-disabled', 'true');
    try {
      const enabled = await readNativeStatus();
      paint(button, enabled, 'هذا الإعداد يخص هذا الجهاز. عند تفعيله يمنع Android التقاط شاشة التطبيق في الوسائل المدعومة.');
      button.disabled = false;
      button.setAttribute('aria-disabled', 'false');
    } catch (error) {
      paint(button, false, 'تعذر قراءة حالة حماية الشاشة: ' + (error?.message || 'خطأ غير معروف'));
    }
  }

  async function toggle(button) {
    if (!plugin || !isAndroidNative || button.disabled) return;
    const next = button.dataset.enabled !== '1';
    button.disabled = true;
    const message = byId('aseel-native-screen-secure-status');
    if (message) message.textContent = next ? 'جارٍ تفعيل منع تصوير الشاشة…' : 'جارٍ إيقاف منع تصوير الشاشة…';
    try {
      const result = await plugin.setEnabled({ enabled: next });
      if (result?.enabled !== next) throw new Error('native_state_not_confirmed');
      localStorage.setItem(STORAGE_KEY, next ? '1' : '0');
      paint(button, next, next ? 'تم تفعيل الحماية على هذا الجهاز. قد تظهر الشاشة سوداء في لقطات الشاشة والتسجيلات المدعومة.' : 'تم إيقاف الحماية على هذا الجهاز.');
    } catch (error) {
      paint(button, !next, 'تعذر تغيير حماية الشاشة: ' + (error?.message || 'خطأ غير معروف'));
    } finally {
      button.disabled = false;
      button.setAttribute('aria-disabled', 'false');
    }
  }

  document.addEventListener('click', (event) => {
    const button = event.target?.closest?.('#aseel-native-screen-secure-toggle');
    if (button) {
      event.preventDefault();
      toggle(button);
    }
  });

  function boot() {
    if (plugin) {
      applySavedState().catch((error) => console.warn('[AseelScreenSecurity] Restore failed.', error));
    }
    refreshButton();
    if (document.body && window.MutationObserver) {
      let lastButton = null;
      const observer = new MutationObserver(() => {
        const currentButton = byId('aseel-native-screen-secure-toggle');
        if (currentButton !== lastButton) {
          lastButton = currentButton;
          if (currentButton) refreshButton();
        }
      });
      observer.observe(document.body, { childList: true, subtree: true });
    }
  }

  window.AseelNativeScreenSecurity = {
    available: isAndroidNative && !!plugin,
    refresh: refreshButton,
    getEnabled: readNativeStatus
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();
