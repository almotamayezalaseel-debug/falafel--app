/* Al-Mutamayiz Al-Aseel — P8.0 admin audit fixes.
 * Makes customer point adjustments cloud-backed, idempotent and AAL2 protected.
 * Removes the duplicate local-only customer management surface from the owner UI,
 * without deleting local cache, customer sessions, carts or offline order queues.
 */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const busy = new Set();
  const ownerReady = () => !!(
    navigator.onLine === true &&
    window.v45IsCloudOwner?.() === true &&
    window.v21OwnerIsVerified?.() === true &&
    window.v21OwnerToken?.()
  );
  const notify = (message, isError = false) => {
    try { window.AseelOperationFeedback?.[isError ? 'error' : 'success']?.(message); } catch (_) {}
    window.alert(message);
  };
  const normalizePhone = (value) => String(value ?? '').replace(/\D+/g, '');
  const customerByPhone = (phone) => {
    try {
      const wanted = normalizePhone(phone);
      // Only act on a cloud-linked customer. A phone-only local cache record
      // must never shadow a real Supabase customer with the same phone.
      return (Array.isArray(customersDB) ? customersDB : []).find(c =>
        c && c.cloudId && normalizePhone(c.phone) === wanted
      ) || null;
    } catch (_) { return null; }
  };
  const supabaseConfig = () => {
    // Supabase URL and publishable key are public client configuration, not server secrets.
    const url = 'https://cvoicturjwrzqnqufjwu.supabase.co';
    const key = 'sb_publishable_5LjJ0hsfu97w_eBhwpho2g_hpY-4X4i';
    const token = window.v21OwnerToken?.() || '';
    if (!key || !token) throw new Error('جلسة المالك السحابية غير جاهزة. أعد تسجيل الدخول والتحقق الثنائي.');
    return { url, key, token };
  };
  async function adjustCloudPoints(customer, delta, reason) {
    if (!ownerReady()) throw new Error('يتطلب تعديل النقاط اتصالاً بالإنترنت وجلسة مالك موثقة بالمصادقة الثنائية.');
    if (!customer?.cloudId) throw new Error('هذا السجل ليس مرتبطاً بحساب عميل سحابي؛ لم نغيّر أي نقاط محلية.');
    if (!Number.isInteger(delta) || delta === 0) throw new Error('قيمة النقاط يجب أن تكون عدداً صحيحاً غير صفري.');
    const {url,key,token} = supabaseConfig();
    const pendingKey = 'aseel_p8_points_pending:' + String(customer.cloudId) + ':' + String(delta) + ':' + String(reason || '');
    let operationId = '';
    try { operationId = localStorage.getItem(pendingKey) || ''; } catch (_) {}
    if (!operationId) { operationId = crypto.randomUUID(); try { localStorage.setItem(pendingKey, operationId); } catch (_) {} }
    const response = await fetch(url + '/rest/v1/rpc/owner_adjust_customer_points_aal2_v1', {
      method: 'POST',
      headers: {
        apikey: key,
        Authorization: 'Bearer ' + token,
        'Content-Type': 'application/json',
        Accept: 'application/json'
      },
      body: JSON.stringify({
        p_customer_id: String(customer.cloudId),
        p_delta: delta,
        p_reason: String(reason || 'تعديل نقاط من لوحة المالك'),
        p_operation_id: operationId
      }),
      cache: 'no-store'
    });
    const bodyText = await response.text();
    let data = null;
    try { data = bodyText ? JSON.parse(bodyText) : null; } catch (_) { data = bodyText; }
    if (!response.ok) {
      // Definitive client/auth/validation failures did not commit; keep keys only for ambiguous server failures.
      if (response.status >= 400 && response.status < 500) { try { localStorage.removeItem(pendingKey); } catch (_) {} }
      const message = data?.message || data?.details || data?.hint || data?.error || ('HTTP ' + response.status);
      throw new Error(String(message));
    }
    if (!data || data.success !== true || !Number.isInteger(Number(data.new_balance))) {
      throw new Error('لم يؤكد الخادم نجاح تعديل النقاط ورصيد العميل.');
    }
    try { localStorage.removeItem(pendingKey); } catch (_) {}
    customer.points = Number(data.new_balance);
    customer.points_balance = Number(data.new_balance);
    try { localStorage.setItem('almutamayiz_customers_v9', JSON.stringify(customersDB)); } catch (_) {}
    try { window.v29RenderOwnerCustomers?.(); } catch (_) {}
    try { if (typeof renderOwnerDashboard === 'function') renderOwnerDashboard(); } catch (_) {}
    return data;
  }

  window.ownerAdjustCustomerPointsV21 = async function (phone, delta) {
    const key = 'adjust:' + String(phone);
    if (busy.has(key)) return false;
    const customer = customerByPhone(phone);
    if (!customer) { notify('لم يتم العثور على العميل في القائمة السحابية الحالية.', true); return false; }
    const amount = Number(delta);
    if (!Number.isInteger(amount) || amount === 0) { notify('أدخل عدداً صحيحاً غير صفري من النقاط.', true); return false; }
    if (Number(customer.points_balance ?? customer.points ?? 0) + amount < 0) { notify('لا يمكن أن يصبح رصيد النقاط سالباً.', true); return false; }
    busy.add(key);
    try {
      const result = await adjustCloudPoints(customer, amount, amount > 0 ? 'إضافة نقاط يدوية من لوحة المالك' : 'خصم نقاط يدوية من لوحة المالك');
      notify((result.duplicate ? 'العملية سبق تنفيذها.' : 'تم حفظ تعديل النقاط في السحابة ودفتر النقاط.') + ' الرصيد الجديد: ' + result.new_balance + ' نقطة.');
      return true;
    } catch (error) {
      notify('لم يتم تعديل النقاط. لم يتغير رصيد العميل: ' + (error?.message || 'خطأ غير معروف'), true);
      return false;
    } finally { busy.delete(key); }
  };

  window.ownerClearCustomerPointsV21 = async function (phone) {
    const key = 'clear:' + String(phone);
    if (busy.has(key)) return false;
    const customer = customerByPhone(phone);
    if (!customer) { notify('لم يتم العثور على العميل في القائمة السحابية الحالية.', true); return false; }
    const balance = Number(customer.points_balance ?? customer.points ?? 0);
    if (!Number.isInteger(balance) || balance < 0) { notify('تعذر قراءة رصيد النقاط الحالي بصورة صحيحة.', true); return false; }
    if (balance === 0) { notify('رصيد العميل صفر بالفعل.'); return true; }
    if (!window.confirm('سيتم تصفير رصيد النقاط الحالي وتسجيل الخصم في دفتر النقاط. لن يتم حذف حساب العميل أو طلباته. هل تريد المتابعة؟')) return false;
    busy.add(key);
    try {
      const result = await adjustCloudPoints(customer, -balance, 'تصفير رصيد النقاط يدوياً من لوحة المالك');
      notify('تم تصفير رصيد النقاط في السحابة وتسجيل العملية في دفتر النقاط.');
      return true;
    } catch (error) {
      notify('تعذر تصفير النقاط؛ لم يتم حذف الحساب أو تعديل الرصيد: ' + (error?.message || 'خطأ غير معروف'), true);
      return false;
    } finally { busy.delete(key); }
  };

  function hideDuplicateLocalCustomerPanel() {
    const duplicate = $('v29-owner-manager');
    if (duplicate) {
      duplicate.hidden = true;
      duplicate.setAttribute('aria-hidden','true');
      duplicate.style.setProperty('display','none','important');
    }
    const cloud = $('owner-customers-list');
    if (cloud && !cloud.dataset.p8CloudSourceNote) {
      const note = document.createElement('p');
      note.className = 'text-xs text-emerald-200 border border-emerald-700/50 bg-emerald-950/30 rounded-lg p-2 mb-2';
      note.textContent = 'هذه القائمة تعرض حسابات العملاء السحابية المعتمدة. التعديلات على النقاط تُحفظ في السحابة ودفتر النقاط بعد تحقق المالك الثنائي.';
      cloud.parentElement?.insertBefore(note, cloud);
      cloud.dataset.p8CloudSourceNote = '1';
    }
  }

  function ensureNavCleanup() {
    hideDuplicateLocalCustomerPanel();
    const nav = $('p7-owner-nav');
    if (!nav) return;
    const invalid = ['v41-paid-owner-box','v22-booking-form','v45-cancelled-orders','v46-bookings-manager','v29-owner-customer-list','v41-reset-phone','v46-notification-history','v46-notification-schedule','v40-owner-toggle','v29-owner-manager'];
    nav.querySelectorAll('button[data-target]').forEach(button => {
      if (invalid.includes(button.dataset.target)) button.remove();
    });
    nav.querySelectorAll('.p7-nav-group').forEach(group => {
      if (!group.querySelector('.p7-nav-link')) group.remove();
    });
    // Make the current link visibly active; P7 sets aria-current="page".
    const style = $('p8-admin-fix-style') || document.createElement('style');
    style.id = 'p8-admin-fix-style';
    style.textContent = '#p7-admin-sidebar .p7-nav-link[aria-current="page"]{background:#1b2b43!important;border-color:rgba(212,175,55,.6)!important;color:#fff!important}#v29-owner-manager{display:none!important}';
    if (!style.isConnected) document.head.appendChild(style);
  }

  function boot() {
    hideDuplicateLocalCustomerPanel();
    ensureNavCleanup();
    const observer = new MutationObserver(() => { hideDuplicateLocalCustomerPanel(); ensureNavCleanup(); });
    observer.observe(document.body, {childList:true,subtree:true});
    document.addEventListener('v46-owner-ready', () => setTimeout(ensureNavCleanup, 120));
    document.addEventListener('v45-owner-ready', () => setTimeout(ensureNavCleanup, 120));
    window.addEventListener('storage', hideDuplicateLocalCustomerPanel);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, {once:true});
  else boot();
})();
