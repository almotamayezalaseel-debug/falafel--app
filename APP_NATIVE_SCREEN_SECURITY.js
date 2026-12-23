(function () {
  'use strict';
  const cap = window.Capacitor;
  const nativeAndroid = !!(cap && cap.isNativePlatform?.() && cap.getPlatform?.() === 'android');
  let plugin = null;
  try { if (nativeAndroid) plugin = cap.registerPlugin('ScreenSecurity'); } catch (e) { console.warn('[AseelScreenSecurity]', e); }
  const $ = (id) => document.getElementById(id);

  function ensureOwnerControl() {
    const host = $('v46-settings-security');
    if (!host || $('aseel-native-screen-secure-block')) return;
    const block = document.createElement('div');
    block.id = 'aseel-native-screen-secure-block';
    block.className = 'v45-owner-badge';
    block.innerHTML = '<b style="display:block;color:#bae6fd;font-size:13px;margin-bottom:7px">منع تصوير الشاشة والتسجيل</b><p class="v45-note">حماية خاصة بجهاز المالك داخل تطبيق Android الأصلي. تبدأ متوقفة ويمكن تفعيلها من هنا.</p><button id="aseel-native-screen-secure-toggle" type="button" role="switch" aria-checked="false" data-enabled="0" style="display:flex;align-items:center;justify-content:space-between;width:100%;min-height:48px;padding:10px 12px;border-radius:12px;background:#1f2937;color:#fff;border:1px solid #38bdf8"><span>حماية لقطات الشاشة</span><b id="aseel-native-screen-secure-state">متوقفة</b></button><p id="aseel-native-screen-secure-status" class="v45-note" role="status" aria-live="polite">تعمل في تطبيق Android الأصلي فقط.</p>';
    host.appendChild(block);
    refresh();
  }

  function paint(enabled, message) {
    const button = $('aseel-native-screen-secure-toggle');
    if (!button) return;
    button.dataset.enabled = enabled ? '1' : '0';
    button.setAttribute('aria-checked', enabled ? 'true' : 'false');
    button.style.background = enabled ? '#075985' : '#1f2937';
    const state = $('aseel-native-screen-secure-state');
    if (state) state.textContent = enabled ? 'مفعّلة' : 'متوقفة';
    const status = $('aseel-native-screen-secure-status');
    if (status && message) status.textContent = message;
  }

  async function refresh() {
    const button = $('aseel-native-screen-secure-toggle');
    if (!button) return;
    if (!nativeAndroid || !plugin) {
      button.disabled = true;
      button.setAttribute('aria-disabled', 'true');
      paint(false, 'ميزة منع التصوير تعمل في تطبيق Android الأصلي فقط، ولا تعمل من المتصفح أو اختصار الشاشة الرئيسية.');
      return;
    }
    button.disabled = true;
    try {
      const result = await plugin.getStatus();
      paint(result?.enabled === true, 'عند التفعيل يمنع Android لقطات الشاشة والتسجيل على شاشات التطبيق المدعومة.');
      button.disabled = false;
      button.setAttribute('aria-disabled', 'false');
    } catch (error) {
      paint(false, 'تعذر قراءة حالة الحماية: ' + String(error?.message || 'خطأ غير معروف'));
    }
  }

  async function toggle(button) {
    if (!plugin || !nativeAndroid || button.disabled) return;
    const enabled = button.dataset.enabled !== '1';
    button.disabled = true;
    try {
      const result = await plugin.setEnabled({ enabled });
      if (result?.enabled !== enabled) throw new Error('native_state_not_confirmed');
      paint(enabled, enabled ? 'تم تفعيل حماية الشاشة على هذا الجهاز.' : 'تم إيقاف حماية الشاشة على هذا الجهاز.');
    } catch (error) {
      paint(!enabled, 'تعذر تغيير الحماية: ' + String(error?.message || 'خطأ غير معروف'));
    } finally {
      button.disabled = false;
    }
  }

  document.addEventListener('click', (event) => {
    const button = event.target?.closest?.('#aseel-native-screen-secure-toggle');
    if (button) { event.preventDefault(); toggle(button); }
  });

  function boot() {
    ensureOwnerControl();
    if (document.body && window.MutationObserver) {
      const observer = new MutationObserver(ensureOwnerControl);
      observer.observe(document.body, { childList: true, subtree: true });
    }
  }
  window.AseelNativeScreenSecurity = { available: nativeAndroid && !!plugin, refresh };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();
})();
