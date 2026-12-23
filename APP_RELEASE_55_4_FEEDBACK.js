/* Release 55.4.0 — customer feedback refinements.
 * Uses existing settings/storage/services only; no database schema or secrets changed.
 */
(function () {
  'use strict';
  if (window.__ASEEL_55_4_FEEDBACK__) return;
  window.__ASEEL_55_4_FEEDBACK__ = true;
  const $ = (id) => document.getElementById(id);

  function paintPriority() {
    const group = $('r7-order-priority-buttons');
    if (!group) return;
    const selected = $('r7-order-priority')?.value || 'normal';
    group.querySelectorAll('button[data-priority]').forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.priority === selected));
      button.setAttribute('aria-label', button.textContent.trim() + (button.dataset.priority === selected ? ' — محدد' : ''));
    });
  }

  function paintMapCopy() {
    const button = $('v40-map-send');
    if (button && button.textContent.trim() !== 'حفظ الموقع المفضل') button.textContent = 'حفظ الموقع المفضل';
    const state = $('v40-map-state');
    if (state && !state.textContent.trim()) {
      state.textContent = 'حدد موقعك تلقائياً أو الصق رابط Google Maps، ثم اضغط «حفظ الموقع المفضل». سيبقى محفوظاً على هذا الجهاز لاستخدامه في الطلبات القادمة.';
    }
  }

  function permissionLabel() {
    if (!('Notification' in window)) return 'هذا المتصفح لا يدعم إشعارات الويب.';
    if (Notification.permission === 'denied') return 'إذن الإشعارات مرفوض من إعدادات الهاتف أو المتصفح. غيّره إلى «سماح» من إعدادات الموقع أولاً.';
    if (Notification.permission !== 'granted') return 'الإشعارات متوقفة؛ لم يُمنح التطبيق إذن الإشعارات بعد.';
    return localStorage.getItem('alaseel_v46_fcm_enabled') === '1'
      ? 'الإشعارات مفعّلة ومسجلة لهذا الجهاز.'
      : 'إذن النظام مسموح، لكن تسجيل هذا الجهاز لاستقبال إشعارات التطبيق غير مفعّل.';
  }

  function setNotificationToggle(button, status) {
    const enabled = ('Notification' in window) && Notification.permission === 'granted' && localStorage.getItem('alaseel_v46_fcm_enabled') === '1';
    button.setAttribute('aria-pressed', String(enabled));
    button.dataset.enabled = enabled ? '1' : '0';
    button.innerHTML = `<span><b>إشعارات هذا الجهاز</b><small style="display:block;margin-top:4px;color:#cbd5e1;font-size:11px">${enabled ? 'مفعّلة' : 'متوقفة'}</small></span><span class="aseel-switch-track" aria-hidden="true"></span>`;
    status.textContent = permissionLabel();
    button.disabled = !('Notification' in window) || Notification.permission === 'denied';
    button.title = button.disabled ? 'غيّر إذن الإشعارات من إعدادات Android أو المتصفح.' : (enabled ? 'اضغط لإيقاف استقبال إشعارات هذا الجهاز.' : 'اضغط لتفعيل استقبال إشعارات هذا الجهاز.');
  }

  async function toggleNotifications(button, status) {
    if (button.dataset.busy === '1') return;
    button.dataset.busy = '1'; button.disabled = true;
    try {
      const enabled = button.dataset.enabled === '1';
      if (enabled) {
        if (typeof window.v46DisablePushForThisDevice !== 'function') throw new Error('خيار إيقاف تسجيل الإشعارات غير متاح في هذا البناء.');
        status.textContent = 'جارٍ إيقاف تسجيل هذا الجهاز للإشعارات…';
        await window.v46DisablePushForThisDevice();
        status.textContent = 'تم إيقاف تسجيل هذا الجهاز. إذن Android نفسه يبقى مسموحاً، ويمكنك إيقافه نهائياً من إعدادات الهاتف.';
      } else {
        if (Notification.permission === 'denied') throw new Error('الإذن مرفوض من النظام. افتح إعدادات التطبيق أو الموقع في Android واجعله «سماح».');
        if (typeof window.v46EnablePush !== 'function') throw new Error('خدمة الإشعارات غير جاهزة حالياً.');
        status.textContent = 'جارٍ طلب الإذن وتسجيل الجهاز…';
        const token = await window.v46EnablePush();
        if (!token || localStorage.getItem('alaseel_v46_fcm_enabled') !== '1') throw new Error('لم يؤكد النظام تفعيل الإشعارات لهذا الجهاز. راجع حالة الإذن وجاهزية Firebase ثم أعد المحاولة.');
        status.textContent = 'تم تفعيل الإشعارات وتسجيل هذا الجهاز.';
      }
    } catch (error) {
      status.textContent = error?.message || 'تعذر تغيير إعداد الإشعارات.';
    } finally {
      delete button.dataset.busy;
      setNotificationToggle(button, status);
      button.disabled = !('Notification' in window) || Notification.permission === 'denied';
    }
  }

  function enhanceSettings() {
    const host = $('v45-settings-body');
    if (!host) return;
    let section = $('v554-device-switches');
    if (!section) {
      section = document.createElement('section');
      section.id = 'v554-device-switches';
      section.className = 'v46-settings-section';
      section.innerHTML = `
        <h3>تشغيل وإيقاف وظائف الجهاز</h3>
        <p class="v45-note">تظهر حالة كل خيار بوضوح. بعض أذونات Android لا يستطيع التطبيق سحبها بنفسه؛ عندها تُدار من إعدادات الهاتف.</p>
        <button id="v554-notifications-toggle" class="aseel-setting-switch" type="button" aria-pressed="false"><span><b>إشعارات هذا الجهاز</b><small style="display:block;margin-top:4px;color:#cbd5e1;font-size:11px">جارٍ فحص الحالة…</small></span><span class="aseel-switch-track" aria-hidden="true"></span></button>
        <p id="v554-notifications-status" class="v45-note" role="status" aria-live="polite"></p>
      `;
      const device = $('v46-settings-device');
      if (device) device.insertAdjacentElement('afterend', section);
      else host.prepend(section);
      const button = $('v554-notifications-toggle'), status = $('v554-notifications-status');
      button?.addEventListener('click', () => toggleNotifications(button, status));
    }
    const pushButton = $('v554-notifications-toggle'), pushStatus = $('v554-notifications-status');
    if (pushButton && pushStatus && !pushButton.dataset.busy) setNotificationToggle(pushButton, pushStatus);

    const passkey = $('v50-passkey-toggle');
    if (passkey) {
      const enabled = passkey.dataset.enabled === '1';
      passkey.setAttribute('aria-pressed', String(enabled));
      passkey.dataset.enabled = enabled ? '1' : '0';
      if (!passkey.dataset.v554Labelled) {
        passkey.dataset.v554Labelled = '1';
        passkey.addEventListener('click', () => setTimeout(enhanceSettings, 120));
        if (window.MutationObserver) {
          const stateObserver = new MutationObserver(() => passkey.setAttribute('aria-pressed', String(passkey.dataset.enabled === '1')));
          stateObserver.observe(passkey, { attributes: true, attributeFilter: ['data-enabled'] });
        }
      }
      const status = $('v50-passkey-status');
      if (status && !passkey.disabled && !status.textContent.includes('مفعّل') && !status.textContent.includes('متوقف')) {
        status.textContent = enabled ? 'حالة البصمة: مفعّلة لهذا الحساب.' : 'حالة البصمة: متوقفة لهذا الحساب.';
      }
    }
  }

  function installSettingsHook() {
    const original = window.v45OpenSettings;
    if (typeof original === 'function' && !original.__v554Wrapped) {
      const wrapped = function () {
        const result = original.apply(this, arguments);
        setTimeout(enhanceSettings, 0);
        setTimeout(enhanceSettings, 120);
        return result;
      };
      wrapped.__v554Wrapped = true;
      window.v45OpenSettings = wrapped;
    }
    const body = $('v45-settings-body');
    if (body && window.MutationObserver && !body.dataset.v554Observer) {
      body.dataset.v554Observer = '1';
      const observer = new MutationObserver(() => {
        // Reinsert only if renderSettings replaced the entire settings body.
        if (!$('v554-device-switches')) requestAnimationFrame(enhanceSettings);
      });
      observer.observe(body, { childList: true, subtree: true });
    }
  }

  function boot() {
    paintPriority(); paintMapCopy(); installSettingsHook(); enhanceSettings();
    document.addEventListener('click', (event) => {
      if (event.target?.closest?.('#r7-order-priority-buttons button')) setTimeout(paintPriority, 0);
    }, true);
    document.addEventListener('change', (event) => {
      if (event.target?.id === 'r7-order-priority') paintPriority();
    }, true);
    const mapBox = $('v40-map-box');
    if (mapBox && window.MutationObserver && !mapBox.dataset.v554Observer) {
      mapBox.dataset.v554Observer = '1';
      new MutationObserver(paintMapCopy).observe(mapBox, { childList: true, subtree: true });
    }
    if (document.body && window.MutationObserver && !document.body.dataset.v554MapDiscovery) {
      document.body.dataset.v554MapDiscovery = '1';
      new MutationObserver((records) => {
        if (records.some((record) => [...record.addedNodes].some((node) => node.nodeType === 1 && (node.id === 'v40-map-box' || node.querySelector?.('#v40-map-box'))))) {
          paintMapCopy();
          const box = $('v40-map-box');
          if (box && window.MutationObserver && !box.dataset.v554Observer) {
            box.dataset.v554Observer = '1';
            new MutationObserver(paintMapCopy).observe(box, { childList: true, subtree: true });
          }
        }
      }).observe(document.body, { childList: true, subtree: true });
    }
    document.addEventListener('v50-passkey-settings-updated', enhanceSettings);
    document.addEventListener('v46-owner-ready', () => { setTimeout(installSettingsHook, 0); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();
})();
