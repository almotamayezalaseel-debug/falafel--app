/* R8.3 — optional first-visit push invitation. Browser permission is requested
   only after an explicit user click; the invitation can always be skipped. */
(function installPushOnboarding(root, doc) {
  'use strict';
  const KEY = 'alaseel_push_optin_decision_v1';
  const state = root.__ASEEL_PUSH_ONBOARDING__ = { version: '1.0.0', shown: false, status: 'waiting' };
  if (!doc || !doc.createElement) return;

  const text = value => String(value == null ? '' : value);
  const supported = () => root.__ASEEL_PUSH_SENDER_READY__ === true && !!(root.isSecureContext && root.location?.protocol === 'https:' &&
    'Notification' in root && 'serviceWorker' in root.navigator &&
    typeof root.v46EnablePush === 'function');

  function close() {
    const panel = doc.getElementById('aseel-push-onboarding');
    if (panel) panel.remove();
  }

  function defer() {
    try { root.localStorage.setItem(KEY, 'later'); } catch (_) {}
    state.status = 'deferred';
    close();
  }

  async function enable(button, output) {
    button.disabled = true;
    button.textContent = 'جارٍ تجهيز الإشعارات…';
    output.textContent = 'سيطلب المتصفح الإذن بعد ضغطك، ولن نفعّله دون موافقتك.';
    try {
      const token = await root.v46EnablePush();
      if (!token) throw new Error('لم يؤكد الخادم تسجيل جهازك. يمكنك المحاولة لاحقًا من نافذة الإشعارات.');
      try { root.localStorage.setItem(KEY, 'enabled'); } catch (_) {}
      state.status = 'enabled';
      output.textContent = 'تم تسجيل هذا الجهاز لاستقبال الإشعارات.';
      close();
    } catch (error) {
      state.status = 'failed';
      output.textContent = text(error && error.message || error || 'تعذر تفعيل الإشعارات.');
      button.disabled = false;
      button.textContent = 'إعادة المحاولة';
    }
  }

  function show() {
    if (state.shown) return false;
    if (root.__ASEEL_PUSH_SENDER_READY__ !== true) { state.status = 'sender-not-ready'; return false; }
    if (!supported()) { state.status = 'unsupported-or-not-secure'; return false; }
    let decision = '';
    try { decision = root.localStorage.getItem(KEY) || ''; } catch (_) {}
    if (decision) { state.status = decision; return false; }
    if (root.Notification.permission === 'denied') { state.status = 'permission-denied'; return false; }

    const panel = doc.createElement('section');
    panel.id = 'aseel-push-onboarding';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'false');
    panel.setAttribute('aria-labelledby', 'aseel-push-onboarding-title');
    panel.dir = 'rtl';
    panel.style.cssText = 'position:fixed;z-index:76000;left:12px;right:12px;bottom:18px;margin:auto;max-width:520px;background:#101827;color:#fff;border:1.5px solid #d4af37;border-radius:17px;padding:14px;box-shadow:0 12px 40px #000b;font-family:inherit';
    panel.innerHTML = '<h3 id="aseel-push-onboarding-title" style="font-size:15px;font-weight:900;color:#f5d76e">إشعارات المتميز الأصيل</h3>' +
      '<p style="font-size:12px;line-height:1.9;color:#dbe4ef;margin:7px 0 10px">هل ترغب في استقبال العروض الجديدة وتحديثات طلباتك على هذا الجهاز؟ التفعيل اختياري ويمكن تغييره لاحقًا من إعدادات الجهاز.</p>' +
      '<p data-push-onboarding-status role="status" aria-live="polite" style="font-size:11px;line-height:1.7;color:#fde68a;margin:5px 0"></p>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px"><button type="button" data-push-onboarding-enable style="min-height:42px;border-radius:10px;background:#d4af37;color:#111;font-weight:900;padding:8px">تفعيل الإشعارات</button><button type="button" data-push-onboarding-later style="min-height:42px;border-radius:10px;border:1px solid #64748b;color:#fff;font-weight:800;padding:8px">ليس الآن</button></div>';
    doc.body.appendChild(panel);
    panel.querySelector('[data-push-onboarding-enable]').addEventListener('click', event => enable(event.currentTarget, panel.querySelector('[data-push-onboarding-status]')));
    panel.querySelector('[data-push-onboarding-later]').addEventListener('click', defer);
    state.shown = true;
    state.status = 'prompt-shown';
    return true;
  }

  state.show = show;
  state.defer = defer;
  function schedule() {
    // First-run permissions are handled by the single V57 unified permission dialog.
    // Keep the opt-in UI available through state.show for an explicit settings action,
    // but never create a second automatic pop-up on the same visit.
    if (state.shown) return;
    state.status = 'managed-by-v57-single-permissions-dialog';
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', schedule, { once: true });
  else schedule();
  root.addEventListener('load', schedule, { once: true });
})(typeof window !== 'undefined' ? window : globalThis, typeof document !== 'undefined' ? document : null);
