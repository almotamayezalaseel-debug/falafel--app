/* V54 shared phone/email + password bridge. The server resolves customer/worker roles; the same public form hands the configured owner identity to the verified owner gate. */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const sb = window.supabaseClientV45;
  const FUNCTION_NAME = 'v54-customer-phone-auth';
  const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));

  function withTimeout(task, milliseconds, message) {
    let timer;
    return Promise.race([
      Promise.resolve().then(() => typeof task === 'function' ? task() : task),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(message)), milliseconds); }),
    ]).finally(() => clearTimeout(timer));
  }

  function normalizeDigits(value) {
    return String(value ?? '')
      .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
      .replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
  }

  function normalizePhone(value) {
    let digits = normalizeDigits(value).replace(/\D/g, '');
    if (digits.startsWith('00967')) digits = digits.slice(5);
    else if (digits.startsWith('00')) digits = digits.slice(2);
    else if (digits.startsWith('967') && (digits.length === 12 || digits.length === 13)) digits = digits.slice(3);
    if (digits.length === 10 && digits.startsWith('0') && /^(70|71|73|77|78)/.test(digits.slice(1))) digits = digits.slice(1);
    return digits.length >= 9 && digits.length <= 15 ? digits : null;
  }

  function normalizeInputPhone(inputId, selectId) {
    const value = $(inputId)?.value || '';
    const composed = typeof window.v55ComposePhone === 'function' ? window.v55ComposePhone(value, selectId) : value;
    return normalizePhone(composed);
  }

  function normalizeCustomerCode(value) {
    let code = normalizeDigits(value).trim().replace(/\s+/g, '').toUpperCase();
    code = code.replace(/^(?:C-|C|ز-|ز)/u, '');
    return /^[0-9]{6,20}$/.test(code) ? code : null;
  }

  async function invoke(action, payload = {}, timeoutMs = 5000) {
    if (!navigator.onLine) throw new Error('لا يوجد اتصال بالإنترنت. لم نحاول الاتصال بالسحابة.');
    if (!sb?.supabaseUrl || !sb?.supabaseKey) throw new Error('لم تكتمل تهيئة مكتبة الاتصال بالسحابة. أعد تحميل الصفحة عند توفر الإنترنت.');
    const controller = new AbortController();
    const requestBudget = Math.max(1, Math.min(20000, Number(timeoutMs) || 15000));
    const timer = setTimeout(() => controller.abort('timeout'), requestBudget);
    try {
      const headers = { apikey: sb.supabaseKey, 'Content-Type': 'application/json' };
      if (['owner_recovery_list', 'owner_recovery_issue', 'owner_link_list', 'owner_link_approve', 'owner_link_reject', 'contact_email_update'].includes(action)) {
        const sessionResult = await withTimeout(() => sb.auth.getSession(), requestBudget, 'انتهت مهلة التحقق من جلسة الإدارة.');
        const token = sessionResult?.data?.session?.access_token;
        if (!token) throw new Error('يلزم تسجيل الدخول السحابي الموثق قبل تنفيذ هذا الإجراء.');
        headers.Authorization = `Bearer ${token}`;
      }
      const response = await fetch(`${sb.supabaseUrl}/functions/v1/${FUNCTION_NAME}`, {
        method: 'POST', headers, body: JSON.stringify({ action, ...payload }),
        cache: 'no-store', signal: controller.signal,
      });
      const text = await response.text();
      let data = null;
      try { data = text ? JSON.parse(text) : null; } catch (_) { throw new Error('رد خدمة المصادقة غير مفهوم.'); }
      if (!response.ok) {
        const reason = String(data?.message || data?.error || `HTTP ${response.status}`);
        if (response.status === 404 || /function not found|does not exist/i.test(reason)) {
          throw new Error('بوابة الهاتف V54 غير متاحة حالياً. لم يتم إكمال التسجيل أو الدخول.');
        }
        throw new Error(reason);
      }
      if (!data || typeof data !== 'object') throw new Error('رد خدمة المصادقة غير مفهوم.');
      return data;
    } catch (error) {
      if (error?.name === 'AbortError' || error?.message === 'The operation was aborted') {
        throw new Error('انتهت مهلة الاتصال بالسحابة. لم نعلن نجاح العملية؛ تحقق من الإنترنت وحاول مرة أخرى.');
      }
      if (error instanceof TypeError || error?.name === 'NetworkError') {
        throw new Error('تعذر الوصول إلى خدمة التسجيل السحابي. تحقق من الاتصال؛ لم نعلن نجاح العملية.');
      }
      throw error;
    } finally { clearTimeout(timer); }
  }

  function setStatus(node, message, isError = false) {
    if (!node) return;
    node.textContent = String(message || '');
    node.style.color = isError ? '#fca5a5' : '#fde68a';
  }

  async function adoptSession(result, phone, deadlineAt = Date.now() + 5000) {
    const remainingMs = () => Math.max(1, Math.min(20000, deadlineAt - Date.now()));
    if (!result?.session?.access_token || !result?.session?.refresh_token) {
      throw new Error('لم تُرجع الخدمة جلسة دخول صالحة. لم يتم إعلان نجاح الدخول.');
    }
    const adoption = sb.auth.setSession({
      access_token: result.session.access_token,
      refresh_token: result.session.refresh_token,
    });
    let expired = false;
    adoption.then(() => { if (expired) sb.auth.signOut().catch(() => {}); }).catch(() => {});
    let adopted;
    try {
      adopted = await withTimeout(() => adoption, remainingMs(), 'انتهت مهلة اعتماد جلسة العميل. أعد المحاولة؛ لم نعلن نجاح الدخول.');
    } catch (error) { expired = true; throw error; }
    const { data, error } = adopted;
    if (error || !data?.user) throw new Error('وصلت استجابة الدخول لكن لم يستطع التطبيق اعتماد الجلسة.');
    if (typeof window.authCustomerProfile !== 'function') { await sb.auth.signOut(); throw new Error('تعذر تحميل ملف العميل من الخدمة الحالية.'); }
    try {
      await withTimeout(() => window.authCustomerProfile(data.user, phone, result.profile || null, remainingMs()), remainingMs(), 'انتهت مهلة تحميل ملف العميل. لم يتم إعلان نجاح الدخول.');
    } catch (profileError) { await sb.auth.signOut(); throw profileError; }
    $('auth-pass') && ($('auth-pass').value = '');
    $('auth-pass-confirm') && ($('auth-pass-confirm').value = '');
    window.switchTab?.('menu');
    return data.user;
  }

  async function adoptWorkerSession(result, deadlineAt = Date.now() + 5000) {
    const remainingMs = () => Math.max(1, Math.min(20000, deadlineAt - Date.now()));
    const worker = result?.worker;
    if (!result?.session?.access_token || !result?.session?.refresh_token || !worker?.id || worker.active !== true || !worker.branch_id) {
      throw new Error('لم تُرجع الخدمة جلسة عامل نشطة ومرتبطة بفرع. لم يتم اعتماد الدخول.');
    }
    if (typeof window.v53StoreWorkerSession !== 'function') throw new Error('مسار تحويل حساب العامل غير متاح في هذه النسخة.');
    const adoption = sb.auth.setSession({ access_token: result.session.access_token, refresh_token: result.session.refresh_token });
    let expired = false;
    adoption.then(() => { if (expired) sb.auth.signOut({ scope: 'local' }).catch(() => {}); }).catch(() => {});
    let adopted;
    try { adopted = await withTimeout(() => adoption, remainingMs(), 'انتهت مهلة اعتماد جلسة العمل. أعد المحاولة.'); }
    catch (error) { expired = true; throw error; }
    if (adopted?.error || !adopted?.data?.user?.id) throw new Error('تعذر اعتماد هوية العامل عبر Supabase Auth.');
    window.v53StoreWorkerSession(adopted.data.user, worker, adopted.data.session || result.session);
    return adopted.data.user;
  }

  let submitting = false;
  async function submitCustomerAuth() {
    if (submitting) return;
    const mode = typeof authMode === 'string' && authMode === 'register' ? 'register' : 'login';
    const identity = String($('auth-phone')?.value || '').trim();
    const composedIdentity = identity.includes('@') ? identity : (window.v55ComposeCustomerPhone ? window.v55ComposeCustomerPhone(identity) : identity);
    const phone = normalizePhone(composedIdentity);
    const emailIdentity = identity.toLowerCase();
    const isEmailLogin = mode === 'login' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailIdentity);
    const password = String($('auth-pass')?.value || '');
    const name = String($('auth-name')?.value || '').trim();
    const contactEmail = String($('v45-customer-email')?.value || '').trim().toLowerCase();
    const confirmPassword = String($('auth-pass-confirm')?.value || '');
    const button = document.querySelector('#tab-auth button[onclick="submitAuth()"]');

    if (mode === 'register' && !phone) {
      alert('أدخل رقم الهاتف: 9 إلى 15 رقماً، أو اكتبه مع رمز الدولة مثل +967 أو +966.');
      $('auth-phone')?.focus();
      return;
    }
    if (mode === 'login' && !phone && !isEmailLogin) {
      alert('أدخل رقم الهاتف مع رمز الدولة أو البريد الإلكتروني المسجل.');
      $('auth-phone')?.focus();
      return;
    }
    if (password.length < 8 || password.length > 128) {
      alert('كلمة المرور يجب أن تكون من 8 إلى 128 خانة.');
      return;
    }
    if (contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) {
      alert('صيغة البريد الإلكتروني غير صحيحة. اترك الحقل فارغًا إذا لم ترغب بإضافته.');
      return;
    }
    if (mode === 'register') {
      if (!name || name.length > 120) { alert('أدخل الاسم الكامل.'); return; }
      if (password !== confirmPassword) { alert('تأكيد كلمة المرور غير مطابق.'); return; }
      if (typeof extra21HasConsent === 'function' && !extra21HasConsent()) {
        window.showPrivacyPolicyV21?.();
        alert('الموافقة على سياسة الخصوصية والشروط مطلوبة قبل التسجيل.');
        return;
      }
    }

    submitting = true;
    if (button) { button.disabled = true; button.textContent = 'انتظر من فضلك…'; }
    const flowDeadline = Date.now() + 20000;
    const remainingFlowMs = () => Math.max(1, Math.min(20000, flowDeadline - Date.now()));
    try {
      // Owner and customer share the same visible login form. The owner is recognized only
      // by the preconfigured owner email/phone, then V45 verifies the actual Auth password
      // and owner_access role before revealing the private administration tab.
      if (mode === 'login' && typeof window.v45UnifiedOwnerLogin === 'function') {
        const ownerEmail = emailIdentity === 'almotamayezalaseel@gmail.com';
        const ownerPhone = phone === '734620405';
        if (ownerEmail || ownerPhone) {
          const ownerOpened = await window.v45UnifiedOwnerLogin(identity, password);
          if (ownerOpened === true) {
            if ($('auth-phone')) $('auth-phone').value = '';
            if ($('auth-pass')) $('auth-pass').value = '';
            if ($('auth-pass-confirm')) $('auth-pass-confirm').value = '';
            alert('تم التعرف على حساب المالك وفتح إدارة المتميز الأصيل.');
            return;
          }
          throw new Error('لم يتم اعتماد حساب الإدارة. لم يتم فتح لوحة التحكم.');
        }
      }
      const action = mode === 'register' ? 'register' : (isEmailLogin ? 'login_email' : 'login');
      const payload = mode === 'register'
        ? { phone, name, password, contactEmail: contactEmail || null }
        : (isEmailLogin ? { email: emailIdentity, password } : { phone, password });
      const result = await invoke(action, payload, remainingFlowMs());
      if (result.status === 'pending_owner_review') {
        if ($('auth-pass')) $('auth-pass').value = '';
        if ($('auth-pass-confirm')) $('auth-pass-confirm').value = '';
        alert(result.message || 'طلب ربط السجل القديم قيد مراجعة الإدارة. لم يتم الدخول بعد.');
        return;
      }
      if (result.success !== true) throw new Error(result.message || 'تعذر إكمال العملية.');
      if (mode === 'login' && result.worker) {
        await adoptWorkerSession(result, flowDeadline);
        alert('تم التحقق من الحساب وفتح صفحة العمل.');
      } else {
        const adoptedPhone = phone || normalizePhone(result.profile?.phone || '');
        if (!adoptedPhone) throw new Error('لم يرجع الخادم رقم هاتف موثقًا لهذا الحساب؛ لم يتم اعتماد الدخول.');
        const adoptedUser = await adoptSession(result, adoptedPhone, flowDeadline);
        alert(mode === 'register' ? 'تم إنشاء الحساب وتسجيل الدخول بنجاح.' : 'تم تسجيل الدخول بنجاح.');
        if (mode === 'register') {
          document.dispatchEvent(new CustomEvent('v54-customer-registration-complete', { detail: { userId: adoptedUser?.id || null } }));
        }
        window.v41FlushOrderOutbox?.().catch(() => {});
      }
    } catch (error) {
      console.warn('V54 customer auth failed:', String(error?.message || 'unknown'));
      const reason = !navigator.onLine ? 'لا يوجد اتصال بالإنترنت. بقيت بياناتك كما هي ولم نعلن نجاح العملية.' : (error?.message || 'تعذر تسجيل الدخول أو التسجيل. لم نعلن نجاح العملية.');
      alert(reason);
    } finally {
      submitting = false;
      if (button) { button.disabled = false; button.textContent = mode === 'register' ? 'إنشاء الحساب' : 'دخول'; }
    }
  }
  const wrappedSubmit = function () { return submitCustomerAuth.apply(this, arguments); };
  wrappedSubmit.__v45CustomerBridge = true;
  wrappedSubmit.__v54PhoneBridge = true;
  window.submitAuth = wrappedSubmit;
  try { submitAuth = wrappedSubmit; } catch (_) { /* global lexical binding may be immutable */ }

  function ensureRecoveryModal() {
    if ($('v54-recovery-overlay')) return $('v54-recovery-overlay');
    const overlay = document.createElement('div');
    overlay.id = 'v54-recovery-overlay';
    overlay.style.cssText = 'position:fixed;inset:0;z-index:65000;background:#000e;display:none;align-items:center;justify-content:center;padding:12px;direction:rtl';
    overlay.innerHTML = `
      <section style="width:min(100%,440px);max-height:94vh;overflow:auto;background:#101827;color:#fff;border:1.5px solid #d4af37;border-radius:18px;padding:16px;box-shadow:0 20px 70px #000b">
        <h3 style="font-size:18px;font-weight:900;color:#f5d76e;text-align:center">استعادة كلمة المرور بالهاتف</h3>
        <p style="font-size:11px;line-height:1.9;color:#cbd5e1;margin:8px 0">أدخل رقم الهاتف المسجل ورقم العميل (6 خانات فأكثر). يُرسل الطلب إلى الإدارة لمطابقة البيانات والتحقق منها. بعد اعتماد الطلب، تُصدر الإدارة رمزًا مؤقتًا من 6 أرقام وتبلّغك به عبر وسيلة التواصل المعتمدة.</p>
        <div id="v54-recovery-request-form">
          <input id="v54-recovery-phone" class="v45-field" inputmode="tel" autocomplete="tel" placeholder="رقم الهاتف أو مع رمز الدولة">
          <input id="v54-recovery-customer-code" class="v45-field" inputmode="text" maxlength="24" placeholder="رقم العميل C-000000 أو ز-000000 أو أكثر">
          <button type="button" id="v54-recovery-request" class="v45-btn v45-primary">إرسال طلب مراجعة إلى الإدارة</button>
          <p id="v54-recovery-request-status" class="v45-note" aria-live="polite"></p>
          <button type="button" id="v54-show-verify" class="v45-btn">لديّ الرمز المؤقت من الإدارة</button>
        </div>
        <div id="v54-recovery-verify-form" style="display:none">
          <input id="v54-verify-phone" class="v45-field" inputmode="tel" placeholder="رقم الهاتف أو مع رمز الدولة">
          <input id="v54-verify-customer-code" class="v45-field" inputmode="text" maxlength="24" placeholder="رقم العميل C-000000 أو ز-000000 أو أكثر">
          <input id="v54-recovery-code" class="v45-field" inputmode="numeric" maxlength="6" autocomplete="one-time-code" placeholder="الرمز المؤقت الذي وصل من الإدارة">
          <input id="v54-new-password" class="v45-field" type="password" autocomplete="new-password" placeholder="كلمة المرور الجديدة (8 خانات على الأقل)">
          <input id="v54-new-password-confirm" class="v45-field" type="password" autocomplete="new-password" placeholder="تأكيد كلمة المرور الجديدة">
          <button type="button" id="v54-recovery-verify" class="v45-btn v45-primary">التحقق وتحديث كلمة المرور</button>
          <p id="v54-recovery-verify-status" class="v45-note" aria-live="polite"></p>
          <button type="button" id="v54-show-request" class="v45-btn">العودة إلى طلب المراجعة</button>
        </div>
        <button type="button" id="v54-recovery-close" class="v45-btn">إغلاق</button>
      </section>`;
    document.body.appendChild(overlay);
    overlay.addEventListener('click', (event) => { if (event.target === overlay) overlay.style.display = 'none'; });
    $('v54-recovery-close').onclick = () => { overlay.style.display = 'none'; };
    $('v54-show-verify').onclick = () => {
      const phone = normalizeInputPhone('v54-recovery-phone', 'v55-recovery-country');
      $('v54-verify-phone').value = $('v54-recovery-phone').value || '';
      const recoveryCountry = $('v55-recovery-country')?.value;
      if (recoveryCountry && $('v55-verify-country')) $('v55-verify-country').value = recoveryCountry;
      $('v54-verify-customer-code').value = $('v54-recovery-customer-code').value || '';
      $('v54-recovery-request-form').style.display = 'none';
      $('v54-recovery-verify-form').style.display = 'block';
    };
    $('v54-show-request').onclick = () => {
      $('v54-recovery-verify-form').style.display = 'none';
      $('v54-recovery-request-form').style.display = 'block';
    };
    $('v54-recovery-request').onclick = async () => {
      const phone = normalizeInputPhone('v54-recovery-phone', 'v55-recovery-country');
      const code = normalizeCustomerCode($('v54-recovery-customer-code').value || '');
      const out = $('v54-recovery-request-status');
      if (!phone || !code) { setStatus(out, 'أدخل رقم هاتف صحيحًا ورقم عميل صحيحًا (6 خانات فأكثر).', true); return; }
      const button = $('v54-recovery-request'); button.disabled = true; setStatus(out, 'جارٍ إرسال الطلب…');
      try {
        const result = await invoke('recovery_request', { phone, customerCode: code });
        setStatus(out, result.message || 'إذا تطابقت البيانات، سيظهر الطلب للإدارة بعد المراجعة.');
      } catch (error) { setStatus(out, error?.message || 'تعذر إرسال الطلب. لم نكشف حالة الحساب.', true); }
      finally { button.disabled = false; }
    };
    $('v54-recovery-verify').onclick = async () => {
      const phone = normalizeInputPhone('v54-verify-phone', 'v55-verify-country');
      const customerCode = normalizeCustomerCode($('v54-verify-customer-code').value || '');
      const code = normalizeDigits($('v54-recovery-code').value || '').trim();
      const newPassword = $('v54-new-password').value || '';
      const confirmPassword = $('v54-new-password-confirm').value || '';
      const out = $('v54-recovery-verify-status');
      if (!phone || !customerCode || !/^\d{6}$/.test(code) || newPassword.length < 8 || newPassword.length > 128) {
        setStatus(out, 'تحقق من الهاتف ورقم العميل والرمز وكلمة المرور الجديدة.', true); return;
      }
      if (newPassword !== confirmPassword) { setStatus(out, 'تأكيد كلمة المرور غير مطابق.', true); return; }
      const button = $('v54-recovery-verify'); button.disabled = true; setStatus(out, 'جارٍ التحقق…');
      try {
        const result = await invoke('recovery_verify', { phone, customerCode, code, newPassword });
        if (result.success !== true) throw new Error(result.message || 'فشل التحقق.');
        setStatus(out, result.message || 'تم تحديث كلمة المرور.');
        $('v54-recovery-code').value = ''; $('v54-new-password').value = ''; $('v54-new-password-confirm').value = '';
      } catch (error) { setStatus(out, error?.message || 'الرمز غير صحيح أو منتهي أو مستهلك.', true); }
      finally { button.disabled = false; }
    };
    return overlay;
  }

  window.v54OpenRecovery = function () {
    const overlay = ensureRecoveryModal();
    overlay.style.display = 'flex';
    $('v54-recovery-request-form').style.display = 'block';
    $('v54-recovery-verify-form').style.display = 'none';
  };

  function bindForgotPassword() {
    const button = document.querySelector('#tab-auth button[onclick="window.v39ForgotPassword?.()"]');
    if (!button || button.dataset.v54RecoveryBound) return;
    button.dataset.v54RecoveryBound = '1';
    button.textContent = 'نسيت كلمة السر؟';
    button.classList.add('v54-forgot-password-link');
    button.removeAttribute('onclick');
    button.addEventListener('click', window.v54OpenRecovery);
  }

  function ownerCloudReady() {
    return currentUser?.role === 'owner'
      && typeof window.v45IsCloudOwner === 'function'
      && window.v45IsCloudOwner()
      && !!sb?.auth;
  }

  async function invokeOwner(action, payload = {}) {
    if (!ownerCloudReady()) throw new Error('يتطلب هذا الإجراء دخول الإدارة السحابي الموثق. الدخول المحلي وحده لا يكفي لإصدار رمز أو ربط حساب.');
    return await invoke(action, payload);
  }

  function makeText(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    el.textContent = String(text ?? '');
    return el;
  }

  function ensureOwnerPanel() {
    const owner = $('tab-owner-dashboard');
    if (!owner) return null;
    let box = $('v54-owner-auth-management');
    if (box) return box;
    box = document.createElement('section');
    box.id = 'v54-owner-auth-management';
    box.className = 'v21-section space-y-3 mt-4';
    box.innerHTML = `
      <h3 class="font-black text-amber-300 text-base">🔐 V54 — مراجعة ربط العملاء واستعادة كلمة المرور</h3>
      <p class="text-xs text-gray-300 leading-6">هذه الأدوات لا تظهر إلا للمالك. الهاتف ورقم العميل معرّفات للتواصل والبحث وليسا إثبات ملكية وحدهما. قبل ربط سجل قديم أو إصدار رمز استعادة، طابق الاسم وسجل الشراء/الطلبات أو معلومات يعرفها صاحب السجل. الرمز يظهر مرة واحدة ولا يُحفظ في قاعدة البيانات كنص مكشوف.</p>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <button type="button" id="v54-owner-refresh" class="v45-btn v45-primary">تحديث الطلبات</button>
        <span id="v54-owner-status" class="v45-note" aria-live="polite"></span>
      </div>
      <div><h4 class="font-bold text-amber-200 text-sm">طلبات استعادة كلمة المرور</h4><div id="v54-owner-recovery-list" class="space-y-2 mt-2"></div></div>
      <div><h4 class="font-bold text-amber-200 text-sm">طلبات ربط سجلات العملاء القديمة</h4><div id="v54-owner-link-list" class="space-y-2 mt-2"></div></div>
      <p class="text-[10px] text-gray-400 leading-6">إذا لم تكن Edge Function منشورة أو SQL الداعم لم يُعتمد بعد، ستظهر رسالة تعذّر الاتصال ولن تُعلن الأداة نجاحًا وهميًا.</p>`;
    owner.appendChild(box);
    $('v54-owner-refresh').onclick = refreshOwnerPanel;
    return box;
  }

  function renderRecoveryRequests(rows) {
    const host = $('v54-owner-recovery-list');
    if (!host) return;
    host.replaceChildren();
    if (!Array.isArray(rows) || !rows.length) { host.appendChild(makeText('p', 'text-xs text-gray-400', 'لا توجد طلبات استعادة بانتظار المراجعة.')); return; }
    rows.forEach((row) => {
      const card = document.createElement('article');
      card.className = 'rounded-xl border border-slate-600 bg-black/30 p-3 space-y-1';
      card.appendChild(makeText('p', 'text-sm font-bold text-amber-200', `${row.customer_name || 'عميل'} — ${row.phone || ''}`));
      card.appendChild(makeText('p', 'text-xs text-gray-200', `رقم العميل: ${row.customer_code || '—'} · النقاط: ${Number(row.points_balance || 0)} · الحالة: ${row.status || ''}`));
      card.appendChild(makeText('p', 'text-xs text-gray-400', `البريد للتواصل: ${row.contact_email || 'غير مسجل'} · ربط Auth: ${row.auth_linked ? 'نعم' : 'لا'}`));
      card.appendChild(makeText('p', 'text-[10px] text-gray-500', `تاريخ الطلب: ${row.requested_at || ''}`));
      const action = document.createElement('button');
      action.type = 'button'; action.className = 'v45-btn v45-primary';
      action.textContent = 'تحققت من هوية العميل — إصدار رمز مؤقت';
      action.onclick = async () => {
        if (!row.auth_linked) { alert('لا يمكن إصدار رمز قبل ربط سجل العميل بحساب Auth بعد مراجعة الإدارة.'); return; }
        const ok = confirm('هل راجعت سجل الشراء أو الطلبات أو معلومات يعرفها صاحب السجل؟ لا تعتمد على تطابق الهاتف ورقم العميل وحدهما. الرمز صالح 24 ساعة ويظهر مرة واحدة فقط.');
        if (!ok) return;
        action.disabled = true;
        try {
          const result = await invokeOwner('owner_recovery_issue', { requestId: row.request_id });
          if (result.success !== true || !/^\d{6}$/.test(String(result.code || ''))) throw new Error(result.message || 'لم يؤكد الخادم إصدار الرمز.');
          const code = String(result.code);
          const dialog = document.createElement('div');
          dialog.style.cssText = 'position:fixed;inset:0;z-index:66000;background:#000d;display:flex;align-items:center;justify-content:center;padding:12px';
          const panel = document.createElement('section');
          panel.className = 'v45-panel';
          panel.appendChild(makeText('h3', 'v45-title', 'رمز الاستعادة — يظهر الآن مرة واحدة'));
          const input = document.createElement('input'); input.className = 'v45-field'; input.readOnly = true; input.value = code; input.style.textAlign = 'center'; input.style.fontSize = '24px'; input.style.letterSpacing = '6px';
          panel.appendChild(input);
          panel.appendChild(makeText('p', 'v45-note', 'الصلاحية 24 ساعة. سلّم الرمز مباشرة للعميل بعد التحقق، ولا تحفظه في سجل أو محادثة عامة.'));
          const copy = document.createElement('button'); copy.type = 'button'; copy.className = 'v45-btn v45-primary'; copy.textContent = 'نسخ الرمز'; copy.onclick = async () => { try { await navigator.clipboard.writeText(code); copy.textContent = 'تم النسخ'; } catch (_) { input.select(); } };
          const close = document.createElement('button'); close.type = 'button'; close.className = 'v45-btn'; close.textContent = 'إغلاق'; close.onclick = () => { input.value = ''; dialog.remove(); refreshOwnerPanel(); };
          panel.append(copy, close); dialog.appendChild(panel); document.body.appendChild(dialog);
        } catch (error) { alert(error?.message || 'تعذر إصدار الرمز.'); action.disabled = false; }
      };
      card.appendChild(action); host.appendChild(card);
    });
  }

  function renderLinkRequests(rows) {
    const host = $('v54-owner-link-list');
    if (!host) return;
    host.replaceChildren();
    if (!Array.isArray(rows) || !rows.length) { host.appendChild(makeText('p', 'text-xs text-gray-400', 'لا توجد طلبات ربط سجلات قديمة بانتظار المراجعة.')); return; }
    rows.forEach((row) => {
      const card = document.createElement('article');
      card.className = 'rounded-xl border border-slate-600 bg-black/30 p-3 space-y-1';
      card.appendChild(makeText('p', 'text-sm font-bold text-amber-200', `${row.existing_customer_name || 'عميل قديم'} — ${row.phone || ''}`));
      card.appendChild(makeText('p', 'text-xs text-gray-200', `رقم العميل: ${row.customer_code || '—'} · النقاط الحالية: ${Number(row.points_balance || 0)}`));
      card.appendChild(makeText('p', 'text-xs text-gray-300', `الاسم الذي اقترحه التسجيل: ${row.proposed_name || '—'} · البريد: ${row.proposed_email || 'غير مسجل'}`));
      card.appendChild(makeText('p', 'text-[10px] text-gray-500', `طلب الربط: ${row.requested_at || ''}`));
      const buttons = document.createElement('div'); buttons.className = 'grid grid-cols-2 gap-2';
      const approve = document.createElement('button'); approve.type = 'button'; approve.className = 'v45-btn v45-primary'; approve.textContent = 'اعتماد الربط';
      approve.onclick = async () => {
        if (!confirm('هل طابقت الاسم وسجل الشراء/الطلبات أو معلومات صاحب السجل؟ الهاتف وحده لا يثبت الملكية. سيُربط Auth بالسجل القديم دون تغيير النقاط أو الطلبات.')) return;
        approve.disabled = true;
        try { const result = await invokeOwner('owner_link_approve', { requestId: row.request_id }); if (result.success !== true) throw new Error(result.message || 'لم يؤكد الخادم الربط.'); alert(result.message || 'تم ربط Auth بالسجل القديم.'); await refreshOwnerPanel(); }
        catch (error) { alert(error?.message || 'تعذر اعتماد الربط.'); approve.disabled = false; }
      };
      const reject = document.createElement('button'); reject.type = 'button'; reject.className = 'v45-btn'; reject.textContent = 'رفض الطلب';
      reject.onclick = async () => {
        if (!confirm('رفض طلب الربط؟ لن تتغير بيانات العميل القديم أو نقاطه.')) return;
        reject.disabled = true;
        try { const result = await invokeOwner('owner_link_reject', { requestId: row.request_id }); if (result.success !== true) throw new Error(result.message || 'لم يؤكد الخادم الرفض.'); await refreshOwnerPanel(); }
        catch (error) { alert(error?.message || 'تعذر رفض الطلب.'); reject.disabled = false; }
      };
      buttons.append(approve, reject); card.appendChild(buttons); host.appendChild(card);
    });
  }

  async function refreshOwnerPanel() {
    ensureOwnerPanel();
    const status = $('v54-owner-status');
    if (!ownerCloudReady()) { setStatus(status, 'يلزم دخول الإدارة السحابي عبر Auth؛ الدخول المحلي غير كافٍ لهذه العملية.', true); return; }
    const button = $('v54-owner-refresh'); if (button) button.disabled = true;
    setStatus(status, 'جارٍ تحميل الطلبات…');
    try {
      const [recovery, links] = await Promise.all([
        invokeOwner('owner_recovery_list'), invokeOwner('owner_link_list'),
      ]);
      if (recovery.success !== true || links.success !== true) throw new Error('لم يؤكد الخادم تحميل الطلبات.');
      renderRecoveryRequests(recovery.requests || []);
      renderLinkRequests(links.requests || []);
      setStatus(status, 'تم تحميل الطلبات من الخادم. لم يتم إصدار رمز أو اعتماد ربط تلقائيًا.');
    } catch (error) {
      setStatus(status, error?.message || 'تعذر تحميل طلبات V54.', true);
    } finally { if (button) button.disabled = false; }
  }
  window.v54RefreshOwnerAuthRequests = refreshOwnerPanel;

  function updateOwnerPanelVisibility() {
    const panel = ensureOwnerPanel();
    if (!panel) return;
    panel.style.display = currentUser?.role === 'owner' ? 'block' : 'none';
  }

  function installOwnerHooks() {
    const oldApply = window.applyUserSession;
    if (typeof oldApply === 'function' && !oldApply.__v54OwnerAuth) {
      const wrap = function () { const result = oldApply.apply(this, arguments); updateOwnerPanelVisibility(); return result; };
      wrap.__v54OwnerAuth = true; window.applyUserSession = wrap;
      try { applyUserSession = wrap; } catch (_) { /* no-op */ }
    }
    const oldSwitch = window.switchTab;
    if (typeof oldSwitch === 'function' && !oldSwitch.__v54OwnerAuth) {
      const wrap = function (tab) { const result = oldSwitch.apply(this, arguments); if (tab === 'owner-dashboard') updateOwnerPanelVisibility(); return result; };
      wrap.__v54OwnerAuth = true; window.switchTab = wrap;
      try { switchTab = wrap; } catch (_) { /* no-op */ }
    }
  }

  function init() {
    const email = $('v45-customer-email');
    if (email) { email.required = false; email.placeholder = 'البريد الإلكتروني (اختياري)'; }
    const identity = $('auth-phone');
    if (identity) { identity.type = 'text'; identity.removeAttribute('oninput'); identity.maxLength = 254; identity.autocomplete = 'username'; identity.placeholder = 'رقم الهاتف مع رمز الدولة أو البريد الإلكتروني'; }
    const baseSetAuthMode = window.setAuthMode;
    if (typeof baseSetAuthMode === 'function' && !baseSetAuthMode.__v54EmailAware) {
      const setMode = function(mode) {
        const result = baseSetAuthMode.apply(this, arguments);
        const field = $('auth-phone');
        if (field) { field.type='text'; field.removeAttribute('oninput'); field.maxLength=254; field.autocomplete='username'; field.required=mode==='register'; field.placeholder=mode==='register'?'رقم الهاتف (9 أرقام أو مع رمز الدولة)':'رقم الهاتف مع رمز الدولة أو البريد الإلكتروني'; }
        const wrap = $('v45-customer-email-wrap');
        if (wrap) wrap.classList.toggle('hidden', mode !== 'register');
        if (email) { email.required=false; email.placeholder='البريد الإلكتروني (اختياري)'; }
        const submit=document.querySelector('#tab-auth button[onclick="submitAuth()"]');
        if (submit) submit.textContent=mode==='register'?'إنشاء الحساب':'دخول';
        return result;
      };
      setMode.__v54EmailAware=true; window.setAuthMode=setMode; try { setAuthMode=setMode; } catch (_) {}
    }
    window.setAuthMode?.(typeof authMode==='string'?authMode:'login');
    bindForgotPassword();
    ensureOwnerPanel(); updateOwnerPanelVisibility(); installOwnerHooks();
    if (window.v45IsCloudOwner?.()) refreshOwnerPanel();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
  window.addEventListener('load', () => { const email = $('v45-customer-email'); if (email) { email.required = false; email.placeholder = 'البريد الإلكتروني (اختياري)'; } window.setAuthMode?.(typeof authMode==='string'?authMode:'login'); bindForgotPassword(); updateOwnerPanelVisibility(); });
})();
