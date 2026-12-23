/* Al-Mutamayiz Al-Aseel — Phase 6.0: passkey separation, campaign deep links, admin search and sync actions. */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const sb = window.supabaseClientV45 || window.supabase || null;
  const OWNER_UID_KEY = 'aseel_p6_app_lock_owner_uid_v1';
  const LOCK_PREFIX = 'aseel_p6_app_lock_v1:';
  let lockGateStarted = false;
  let campaignOpenFlight = null;
  let searchFlight = null;

  const esc = (value) => String(value ?? '').replace(/[&<>"']/g, c => ({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
  }[c]));
  const isCloudOwner = () => !!(window.v45IsCloudOwner && window.v45IsCloudOwner() === true && navigator.onLine);
  const currentUser = () => window.currentUser || null;
  const isOwnerView = () => isCloudOwner() || currentUser()?.role === 'owner' || currentUser()?.role === 'مالك';
  const getLockKey = uid => LOCK_PREFIX + String(uid || '');
  const readLock = uid => { try { return localStorage.getItem(getLockKey(uid)) === '1'; } catch (_) { return false; } };
  const writeLock = (uid, enabled) => {
    if (!uid) throw new Error('تعذر تحديد حساب المستخدم الحالي.');
    try { localStorage.setItem(getLockKey(uid), enabled ? '1' : '0'); }
    catch (_) { throw new Error('تعذر حفظ إعداد قفل التطبيق على هذا الجهاز.'); }
  };
  const setStatus = (el, message, bad = false) => {
    if (!el) return;
    el.textContent = String(message || '');
    el.style.color = bad ? '#fca5a5' : '#cbd5e1';
  };
  function addStyles() {
    if ($('p6-admin-polish-style')) return;
    const style = document.createElement('style'); style.id = 'p6-admin-polish-style';
    style.textContent = `
      .p6-card{background:#0b1422;border:1px solid rgba(212,175,55,.48);border-radius:15px;padding:13px;margin:10px 0;color:#f8fafc}
      .p6-card h3{color:#f5d76e;font-weight:1000;font-size:14px;margin:0 0 7px}
      .p6-muted{font-size:11px;line-height:1.85;color:#cbd5e1}
      .p6-btn{min-height:42px;padding:9px 12px;border-radius:10px;background:#1d3554;border:1px solid #6683a4;color:#fff;font-weight:900;font-size:12px}
      .p6-btn.primary{background:#d4af37;border-color:#f8d878;color:#111827}
      .p6-field{width:100%;min-height:43px;padding:9px 11px;border-radius:10px;background:#050b15;border:1px solid #64748b;color:#fff;box-sizing:border-box}
      .p6-search-results{display:grid;gap:7px;margin-top:10px}
      .p6-search-result{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:9px;border:1px solid #354861;border-radius:11px;background:#111d30;text-align:right;color:#fff;width:100%}
      .p6-search-result small{display:block;color:#cbd5e1;font-size:10px;line-height:1.7;margin-top:3px}
      .p6-search-result b{font-size:12px;color:#f5d76e}
      .p6-highlight{outline:3px solid #facc15!important;outline-offset:3px!important;scroll-margin-top:100px!important}
      #p6-app-lock-overlay{position:fixed;inset:0;z-index:2147483000;background:rgba(3,7,18,.97);display:flex;align-items:center;justify-content:center;padding:18px;direction:rtl;color:#fff}
      #p6-app-lock-overlay[hidden]{display:none!important}
      #p6-app-lock-overlay .p6-lock-card{width:min(100%,410px);background:#101827;border:2px solid #d4af37;border-radius:22px;padding:20px;box-shadow:0 18px 60px #000b;text-align:center}
      #p6-app-lock-overlay .p6-lock-card h2{font-size:18px;font-weight:1000;color:#f5d76e;margin:7px 0}
      #p6-app-lock-overlay .p6-lock-card p{font-size:12px;line-height:2;color:#cbd5e1}
      #p6-open-campaign{position:fixed;inset:0;z-index:2147482000;background:#030712ee;display:flex;align-items:center;justify-content:center;padding:14px;direction:rtl;color:#fff}
      #p6-open-campaign[hidden]{display:none!important}
      #p6-open-campaign .p6-campaign-card{width:min(100%,470px);max-height:90dvh;overflow:auto;background:#101827;border:2px solid #d4af37;border-radius:20px;padding:14px;box-shadow:0 20px 65px #000b}
      #p6-open-campaign img{display:block;width:100%;max-height:330px;object-fit:contain;background:#080e19;border-radius:13px;margin:9px 0}
      #p6-sync-one-row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;margin-top:12px;padding:10px;border:1px solid #64748b;border-radius:12px;background:#0b1422}
      @media(max-width:520px){#p6-sync-one-row{grid-template-columns:1fr}.p6-card .p6-search-actions{display:grid;grid-template-columns:1fr 1fr;gap:7px}}
    `;
    document.head.appendChild(style);
  }

  // ---------- Passkeys: account sign-in and app-open lock are two independent settings. ----------
  function ensurePasskeyLockSetting() {
    const section = $('v46-settings-passkey');
    if (!section || $('p6-app-lock-card')) return;
    const existingNote = section.querySelector('.v45-note:last-of-type');
    const card = document.createElement('div'); card.id = 'p6-app-lock-card'; card.className = 'p6-card';
    card.innerHTML = `
      <h3>قفل التطبيق بالبصمة عند فتحه</h3>
      <p class="p6-muted">هذا خيار مستقل عن «الدخول إلى الحساب بالبصمة». الخيار الأول يعرّف الجهاز بحسابك من صفحة الدخول. أما هذا الخيار فيطلب مفتاح المرور عند فتح التطبيق على هذا الجهاز بعد وجود جلسة محفوظة. لا يحذف مفتاح المرور ولا يغيّر إعداد الدخول بالحساب. يحتاج اتصالاً بالإنترنت للتحقق من الحساب.</p>
      <label style="display:flex;align-items:center;gap:10px;margin:10px 0;font-weight:900;font-size:12px">
        <input id="p6-app-lock-toggle" type="checkbox" style="width:20px;height:20px;accent-color:#d4af37">
        طلب البصمة عند فتح التطبيق
      </label>
      <button id="p6-app-lock-save" class="p6-btn primary" type="button">حفظ إعداد قفل التطبيق</button>
      <p id="p6-app-lock-status" class="p6-muted" role="status" aria-live="polite" style="margin-top:7px">جارٍ قراءة إعداد الحساب والجهاز…</p>`;
    section.appendChild(card);
    $('p6-app-lock-save').addEventListener('click', saveAppLockSetting);
    refreshAppLockSetting();
  }
  async function refreshAppLockSetting() {
    const toggle = $('p6-app-lock-toggle'), status = $('p6-app-lock-status');
    if (!toggle || !sb) return;
    try {
      const { data, error } = await sb.auth.getUser();
      if (error) throw error;
      const user = data?.user;
      if (!user?.id) { toggle.disabled = true; setStatus(status, 'سجّل الدخول بحسابك أولاً لإعداد قفل التطبيق.', true); return; }
      const enabled = user.user_metadata?.alaseel_passkey_enabled === true;
      if (!enabled && readLock(user.id)) writeLock(user.id, false);
      toggle.checked = readLock(user.id);
      toggle.disabled = !enabled;
      setStatus(status, enabled
        ? (toggle.checked ? 'قفل التطبيق مفعّل على هذا الجهاز. سيُطلب مفتاح المرور عند فتح التطبيق.' : 'قفل التطبيق متوقف. الدخول بالحساب بالبصمة يبقى متاحاً من صفحة الدخول.')
        : 'سجّل مفتاح المرور للحساب أولاً من زر «تفعيل الدخول بالبصمة»، ثم يمكنك تفعيل قفل التطبيق.');
    } catch (e) { toggle.disabled = true; setStatus(status, e?.message || 'تعذر قراءة إعداد قفل التطبيق.', true); }
  }
  async function saveAppLockSetting() {
    const toggle = $('p6-app-lock-toggle'), button = $('p6-app-lock-save'), status = $('p6-app-lock-status');
    if (!toggle || !sb) return;
    button.disabled = true; setStatus(status, 'جارٍ حفظ إعداد قفل التطبيق…');
    try {
      const { data, error } = await sb.auth.getUser(); if (error) throw error;
      const user = data?.user; if (!user?.id) throw new Error('انتهت جلسة الحساب. سجّل الدخول مجدداً.');
      if (toggle.checked && user.user_metadata?.alaseel_passkey_enabled !== true)
        throw new Error('فعّل الدخول إلى الحساب بالبصمة أولاً، ثم فعّل قفل التطبيق.');
      if (toggle.checked) {
        const env = window.v50PasskeyEnvironment?.();
        if (env) throw new Error(env);
        if (typeof sb.auth.signInWithPasskey !== 'function') throw new Error('ميزة مفاتيح المرور غير متاحة في هذا المتصفح.');
        await window.v50RequirePlatformAuthenticator?.();
      }
      writeLock(user.id, toggle.checked);
      setStatus(status, toggle.checked
        ? 'تم حفظ قفل التطبيق على هذا الجهاز. سيُطلب التحقق بالبصمة عند فتحه لاحقاً.'
        : 'تم إيقاف قفل التطبيق. بقي الدخول بالبصمة للحساب مفعّلاً كما هو.');
    } catch (e) {
      toggle.checked = false;
      setStatus(status, e?.message || 'تعذر حفظ إعداد قفل التطبيق.', true);
    } finally { button.disabled = false; }
  }
  function createLockOverlay() {
    let overlay = $('p6-app-lock-overlay'); if (overlay) return overlay;
    overlay = document.createElement('div'); overlay.id = 'p6-app-lock-overlay'; overlay.hidden = true;
    overlay.innerHTML = `<section class="p6-lock-card">
      <img src="icon-192.png" alt="شعار المتميز الأصيل" style="width:76px;height:76px;object-fit:contain;margin:0 auto 8px">
      <h2>التطبيق محمي بالبصمة</h2>
      <p id="p6-lock-message">تحقق من هويتك لفتح حسابك.</p>
      <button id="p6-lock-unlock" class="p6-btn primary" type="button" style="width:100%;margin-top:10px">🔐 فتح بالبصمة أو مفتاح المرور</button>
      <button id="p6-lock-password" class="p6-btn" type="button" style="width:100%;margin-top:8px">الدخول بكلمة المرور بدلاً من ذلك</button>
      <p id="p6-lock-status" class="p6-muted" role="status" aria-live="polite" style="margin-top:9px"></p>
    </section>`;
    document.body.appendChild(overlay);
    $('p6-lock-unlock').addEventListener('click', unlockAppWithPasskey);
    $('p6-lock-password').addEventListener('click', async () => {
      const status = $('p6-lock-status'); $('p6-lock-password').disabled = true;
      try { await sb?.auth?.signOut(); } catch (_) {}
      try { window.currentUser = null; window.v45OfflineOwnerMode = false; window.applyUserSession?.(); window.switchTab?.('auth'); } catch (_) {}
      overlay.remove();
    });
    return overlay;
  }
  async function unlockAppWithPasskey() {
    const button = $('p6-lock-unlock'), status = $('p6-lock-status');
    button.disabled = true; button.textContent = 'جارٍ التحقق بالبصمة…'; setStatus(status, 'جارٍ التحقق من مفتاح المرور والحساب المرتبط…');
    let previous = null;
    try {
      if (!navigator.onLine) throw new Error('فتح التطبيق بالبصمة يحتاج اتصالاً بالإنترنت. استخدم كلمة المرور عند توفر الاتصال.');
      const old = await sb.auth.getSession(); if (old.error) throw old.error; previous = old.data?.session || null;
      if (!previous?.user?.id) throw new Error('لم تعد هناك جلسة حساب محفوظة. استخدم الدخول العادي.');
      if (typeof sb.auth.signInWithPasskey !== 'function') throw new Error('ميزة مفاتيح المرور غير متاحة في مكتبة التطبيق الحالية.');
      const result = await sb.auth.signInWithPasskey();
      if (result.error) throw result.error;
      const newUser = result.data?.user, newSession = result.data?.session;
      if (!newUser?.id || !newSession?.access_token) throw new Error('لم تُرجع البصمة جلسة موثقة.');
      if (String(newUser.id) !== String(previous.user.id)) {
        await sb.auth.setSession({ access_token: previous.access_token, refresh_token: previous.refresh_token });
        throw new Error('مفتاح المرور اختار حساباً مختلفاً عن الحساب المفتوح. لم يتم تبديل الحساب. اختر مفتاح الحساب الصحيح.');
      }
      const ownerCheck = await sb.from('owner_access').select('user_id,role').eq('user_id', newUser.id).maybeSingle();
      if (ownerCheck.error) throw ownerCheck.error;
      const isOwnerAccount = !!(ownerCheck.data && ['مالك','owner'].includes(String(ownerCheck.data.role || '').trim().toLowerCase()));
      if (isOwnerAccount) {
        if (typeof window.v56OwnerMfaGate !== 'function') throw new Error('بوابة التحقق الثنائي للمالك غير جاهزة.');
        const gate = await window.v56OwnerMfaGate(newSession, newUser, sb);
        if (!gate?.session?.access_token) throw new Error('لم تكتمل المصادقة الثنائية للمالك.');
        window.cloudUser = gate.user || newUser; window.cloudSession = gate.session; window.currentUser = { ...(window.currentUser || {}), auth_user_id: newUser.id, role: 'owner' };
        window.v37AdoptOwnerSession?.({ ...gate.session, user: gate.user || newUser }, Date.now() + 12 * 60 * 60 * 1000);
      } else {
        if (typeof window.authCustomerProfile !== 'function') throw new Error('تعذر تحميل ملف العميل بعد التحقق بالبصمة.');
        await window.authCustomerProfile(newUser, newUser.phone || newUser.email || '', window.currentUser || null);
      }
      window.applyUserSession?.();
      const overlay = $('p6-app-lock-overlay'); if (overlay) overlay.hidden = true;
      document.documentElement.style.overflow = '';
      setStatus(status, 'تم التحقق بنجاح.');
    } catch (e) {
      if (previous && e?.message && !/مختلف عن الحساب/.test(e.message)) {
        try {
          const current = await sb.auth.getSession();
          if (!current.data?.session?.user?.id) await sb.auth.setSession({ access_token: previous.access_token, refresh_token: previous.refresh_token });
        } catch (_) {}
      }
      setStatus(status, e?.message || 'تعذر فتح التطبيق بالبصمة. يمكنك استخدام كلمة المرور.', true);
    } finally { button.disabled = false; button.textContent = '🔐 فتح بالبصمة أو مفتاح المرور'; }
  }
  async function runAppLockGate() {
    if (lockGateStarted || !sb) return;
    lockGateStarted = true;
    try {
      const { data, error } = await sb.auth.getSession(); if (error) throw error;
      const session = data?.session, uid = session?.user?.id;
      if (!uid || !readLock(uid)) return;
      if (session.user.user_metadata?.alaseel_passkey_enabled !== true) { writeLock(uid, false); return; }
      const overlay = createLockOverlay(); overlay.hidden = false;
      document.documentElement.style.overflow = 'hidden';
      setStatus($('p6-lock-status'), navigator.onLine ? 'هذا الجهاز مضبوط على طلب البصمة عند فتح التطبيق.' : 'قفل التطبيق مفعّل. اتصل بالإنترنت ثم استخدم البصمة لفتح الحساب.');
      const originalRemove = overlay.remove.bind(overlay);
      overlay.remove = function () { document.documentElement.style.overflow = ''; originalRemove(); };
    } catch (e) { console.warn('P6 app-lock gate postponed:', e?.message || e); }
  }

  // ---------- Owner home: visible campaign entry, real global search and one-item sync. ----------
  function ensureCampaignEntry() {
    const panel = $('tab-owner-dashboard'); if (!panel || $('p6-open-campaign-manager')) return;
    const card = document.createElement('section'); card.id = 'p6-open-campaign-manager'; card.className = 'p6-card';
    card.innerHTML = `<h3>📣 الإشعارات الخارجية والعروض</h3>
      <p class="p6-muted">إرسال عرض بصورة ونص إلى الأجهزة التي وافقت على الإشعارات، مع فتح صفحة العرض نفسها عند ضغط العميل على الإشعار.</p>
      <button type="button" class="p6-btn primary" id="p6-go-campaigns" style="width:100%">فتح إدارة الإشعارات وإرسال عرض</button>`;
    const anchor = $('v46-owner-landing') || $('v56-owner-drawer-open') || panel.firstElementChild;
    if (anchor?.parentElement === panel) anchor.insertAdjacentElement('afterend', card); else panel.insertBefore(card, panel.firstChild);
    $('p6-go-campaigns').addEventListener('click', () => {
      let target = $('v46-fcm-owner-section');
      if (!target) {
        document.dispatchEvent(new CustomEvent('v46-owner-ready', { detail: { user: window.currentUser } }));
        target = $('v46-fcm-owner-section');
      }
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      else setStatus($('p6-campaign-status'), 'لم تظهر لوحة الإعلانات بعد. أعد فتح لوحة الإدارة بعد اكتمال دخول المالك.');
    });
  }
  function escapeFilter(q) { return String(q || '').replace(/[%,()\\"']/g, ' ').replace(/\s+/g, ' ').trim(); }
  function addSearchResult(group, title, detail, targetId, needle = '') {
    return { group, title, detail, targetId, needle };
  }
  async function cloudSearch(q) {
    if (!isCloudOwner()) throw new Error('البحث الشامل يتطلب دخول المالك السحابي.');
    const term = escapeFilter(q); if (term.length < 2) throw new Error('اكتب حرفين على الأقل للبحث.');
    const like = fields => fields.map(f => `${f}.ilike.%${term}%`).join(',');
    const jobs = [
      ['customers', () => sb.from('customers').select('id,name,phone,customer_code,points_balance,account_status').or(like(['name','phone','customer_code'])).limit(8)],
      ['menu', () => sb.from('menu_items').select('id,name,price,category,available').or(like(['name','description','category'])).limit(8)],
      ['workers', () => sb.from('workers').select('id,name,phone,worker_code,active').or(like(['name','phone','worker_code'])).limit(8)],
      ['branches', () => sb.from('branches').select('id,name,city,is_active').or(like(['name','city'])).limit(8)],
      ['wallets', () => sb.from('wallets').select('id,name,provider,account_number,wallet_type,is_active').or(like(['name','provider','account_number'])).limit(8)],
      ['reviews', () => sb.from('reviews').select('id,user_name,comment,rating,status').or(like(['user_name','comment'])).limit(8)],
      ['campaigns', () => sb.from('external_notifications').select('id,title,message,status,sent_count').or(like(['title','message'])).limit(8)],
      ['settings', () => sb.from('app_settings').select('key').or(like(['key'])).limit(8)]
    ];
    const results = await Promise.all(jobs.map(async ([key, run]) => {
      try { const { data, error } = await run(); if (error) throw error; return { key, rows: data || [] }; }
      catch (error) { return { key, rows: [], error: error?.message || 'غير متاح' }; }
    }));
    const out = [];
    for (const { key, rows } of results) {
      for (const r of rows) {
        if (key === 'customers') out.push(addSearchResult('عميل', r.name || 'عميل', `${r.phone || ''} · ${r.customer_code || ''} · ${Number(r.points_balance)||0} نقطة`, 'owner-customers-list', r.phone || r.name));
        else if (key === 'menu') out.push(addSearchResult('صنف', r.name, `${Number(r.price)||0} ريال · ${r.category || ''} · ${r.available === false ? 'متوقف' : 'متاح'}`, 'owner-items-manage-list', r.name));
        else if (key === 'workers') out.push(addSearchResult('عامل', r.name, `${r.phone || ''} · ${r.worker_code || ''}`, 'v24-workers-list', r.phone || r.name));
        else if (key === 'branches') out.push(addSearchResult('فرع', r.name, `${r.city || ''} · ${r.is_active === false ? 'غير متاح' : 'نشط'}`, 'v22-branches-list', r.name));
        else if (key === 'wallets') out.push(addSearchResult('محفظة', r.name || r.provider, `${r.account_number || ''} · ${r.wallet_type || ''}`, 'v46-wallet-manager', r.account_number || r.name));
        else if (key === 'reviews') out.push(addSearchResult('رأي عميل', r.user_name || 'عميل', `${r.comment || ''} · ${r.status || 'قيد المراجعة'}`, 'owner-feedback-v21', r.user_name));
        else if (key === 'campaigns') out.push(addSearchResult('إعلان', r.title, `${r.message || ''} · ${r.status || ''}`, 'v46-fcm-owner-section', r.title));
        else if (key === 'settings') out.push(addSearchResult('إعداد عام', r.key, 'إعداد محفوظ في لوحة الإدارة', 'v46-settings-passkey', r.key));
      }
    }
    try {
      const { data, error } = await sb.rpc('owner_list_orders_with_source_v1');
      if (!error && Array.isArray(data)) {
        const needle = term.toLowerCase();
        data.filter(o => [o.order_code,o.order_number,o.customer_name,o.customer_phone,o.address,o.delivery_address,o.status].some(v => String(v||'').toLowerCase().includes(needle))).slice(0,10)
          .forEach(o => out.push(addSearchResult('طلب', o.order_code || o.order_number || o.id, `${o.customer_name || ''} · ${o.customer_phone || ''} · ${Number(o.total)||0} ريال · ${o.status || ''}`, 'owner-orders-v21', o.order_code || o.customer_phone || o.customer_name)));
      }
    } catch (_) {}
    // Also search the actual dashboard section labels, including controls that are not DB rows.
    const seen = new Set(out.map(x => `${x.group}:${x.title}`));
    const root = $('tab-owner-dashboard');
    if (root) root.querySelectorAll('h2,h3,h4,summary,button,label').forEach(node => {
      const label = String(node.textContent || '').replace(/\s+/g,' ').trim();
      if (label && label.toLowerCase().includes(term.toLowerCase()) && label.length < 100) {
        const section = node.closest('.v21-section,.v22-admin,.v46-section,.v56-owner-panel,section') || node;
        const targetId = section.id || node.id || 'tab-owner-dashboard';
        const k = `قسم:${label}`; if (!seen.has(k)) { out.push(addSearchResult('قسم أو إعداد', label, 'انتقال مباشر إلى مكان الإعداد في لوحة الإدارة', targetId, label)); seen.add(k); }
      }
    });
    return out;
  }
  function jumpResult(item) {
    try { if (window.P7OwnerWorkspace?.openTarget?.(item.targetId,item.needle) === true) return; } catch (_) {}
    const settingsMatch = /^v46-settings-(.+)$/.exec(String(item.targetId || ''));
    if (settingsMatch) {
      try { window.openSettings?.(); } catch (_) {}
      setTimeout(() => {
        const tab = document.querySelector(`[data-v46-settings-jump="${CSS.escape(settingsMatch[1])}"]`);
        if (tab) tab.click();
        const section = $(item.targetId);
        if (section) {
          section.scrollIntoView({ behavior: 'smooth', block: 'center' });
          section.classList.add('p6-highlight');
          setTimeout(() => section.classList.remove('p6-highlight'), 2400);
        }
      }, 120);
      return;
    }
    const target = $(item.targetId) || $('tab-owner-dashboard');
    if (!target) return;
    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    target.classList.add('p6-highlight'); setTimeout(() => target.classList.remove('p6-highlight'), 2400);
    if (item.needle) {
      const walker = document.createTreeWalker(target, NodeFilter.SHOW_ELEMENT);
      let node, best = null;
      const n = item.needle.toLowerCase();
      while ((node = walker.nextNode())) {
        if (node.children.length === 0 && String(node.textContent || '').toLowerCase().includes(n)) { best = node; break; }
      }
      if (best) { best.scrollIntoView({ behavior: 'smooth', block: 'center' }); best.classList.add('p6-highlight'); setTimeout(() => best.classList.remove('p6-highlight'), 2400); }
    }
  }
  function renderSearchResults(host, items) {
    if (!items.length) { host.innerHTML = '<p class="p6-muted">لم يتم العثور على نتائج. جرّب اسماً أو رقماً أو جزءاً من العنوان.</p>'; return; }
    host.innerHTML = items.slice(0,60).map((x,i) => `<button class="p6-search-result" type="button" data-p6-result="${i}"><span><b>${esc(x.group)} — ${esc(x.title)}</b><small>${esc(x.detail)}</small></span><span aria-hidden="true">فتح ←</span></button>`).join('');
    host.querySelectorAll('[data-p6-result]').forEach(b => b.addEventListener('click', () => jumpResult(items[Number(b.dataset.p6Result)])));
  }
  function ensureGlobalSearch() {
    const panel = $('tab-owner-dashboard'); if (!panel || $('p6-global-search')) return;
    const box = document.createElement('section'); box.id = 'p6-global-search'; box.className = 'p6-card';
    box.innerHTML = `<h3>🔎 البحث الشامل في لوحة الإدارة</h3>
      <p class="p6-muted">ابحث عن عميل أو طلب أو صنف أو عامل أو فرع أو محفظة أو رأي أو إعلان أو إعداد. اضغط زر «بحث» أو Enter؛ النتائج تفتح القسم المطابق.</p>
      <div class="p6-search-actions" style="display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:7px">
        <input id="p6-global-search-input" class="p6-field" type="search" autocomplete="off" placeholder="اكتب الاسم أو رقم الهاتف أو رقم الطلب…">
        <button id="p6-global-search-run" class="p6-btn primary" type="button">بحث</button>
        <button id="p6-global-search-clear" class="p6-btn" type="button">مسح</button>
      </div>
      <p id="p6-global-search-status" class="p6-muted" role="status" aria-live="polite" style="margin-top:7px">جاهز للبحث.</p>
      <div id="p6-global-search-results" class="p6-search-results"></div>`;
    const landing = $('v46-owner-landing');
    if (landing?.parentElement === panel) landing.insertAdjacentElement('afterend', box); else panel.insertBefore(box, panel.firstChild);
    const input = $('p6-global-search-input'), run = $('p6-global-search-run'), clear = $('p6-global-search-clear');
    const execute = async () => {
      if (searchFlight) return;
      const term = String(input.value || '').trim(); if (term.length < 2) { setStatus($('p6-global-search-status'), 'اكتب حرفين على الأقل ثم اضغط بحث.', true); return; }
      searchFlight = true; run.disabled = true; run.textContent = 'جارٍ البحث…'; setStatus($('p6-global-search-status'), 'جارٍ البحث في قاعدة البيانات وأقسام لوحة الإدارة…');
      try { const rows = await cloudSearch(term); renderSearchResults($('p6-global-search-results'), rows); setStatus($('p6-global-search-status'), `اكتمل البحث. النتائج: ${rows.length}.`); }
      catch (e) { renderSearchResults($('p6-global-search-results'), []); setStatus($('p6-global-search-status'), e?.message || 'تعذر إكمال البحث.', true); }
      finally { searchFlight = false; run.disabled = false; run.textContent = 'بحث'; }
    };
    run.addEventListener('click', execute); input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); execute(); } });
    clear.addEventListener('click', () => { input.value = ''; $('p6-global-search-results').innerHTML = ''; setStatus($('p6-global-search-status'), 'تم مسح البحث.'); input.focus(); });
  }
  function ensureSingleItemSync() {
    const panel = $('v56-quick-sync-panel'); if (!panel || $('p6-sync-one-row')) return;
    const box = document.createElement('div'); box.id = 'p6-sync-one-row'; box.innerHTML = `
      <div><label for="p6-sync-one-item" class="p6-muted" style="display:block;margin-bottom:5px;font-weight:900">مزامنة صنف واحد فقط</label>
      <select id="p6-sync-one-item" class="p6-field"><option value="">جارٍ تحميل الأصناف…</option></select>
      <p id="p6-sync-one-status" class="p6-muted" role="status" aria-live="polite" style="margin-top:5px">اختر الصنف ثم اضغط المزامنة.</p></div>
      <button id="p6-sync-one-run" class="p6-btn primary" type="button">مزامنة هذا الصنف</button>`;
    const actions = panel.querySelector('.v56-quick-sync-grid');
    (actions || panel).insertAdjacentElement('afterend', box);
    const fill = () => {
      const select = $('p6-sync-one-item'); if (!select) return;
      const rows = window.v31V22API?.getMenu?.() || [];
      const old = select.value;
      select.innerHTML = '<option value="">اختر الصنف</option>' + rows.map(x => `<option value="${esc(x.id)}">${esc(x.name)} — ${Number(x.price)||0} ريال</option>`).join('');
      if (rows.some(x => String(x.id) === old)) select.value = old;
    };
    fill(); [250, 900, 2200].forEach(ms => setTimeout(fill, ms));
    document.addEventListener('v46-owner-ready', fill); window.addEventListener('aseel-menu-updated', fill);
    $('p6-sync-one-run').addEventListener('click', async () => {
      const id = $('p6-sync-one-item')?.value, status = $('p6-sync-one-status'), button = $('p6-sync-one-run');
      if (!id) { setStatus(status, 'اختر صنفاً من القائمة أولاً.', true); return; }
      if (!isCloudOwner()) { setStatus(status, 'يلزم دخول المالك السحابي والاتصال بالإنترنت.', true); return; }
      if (typeof window.v54SyncAllNow !== 'function') { setStatus(status, 'خدمة المزامنة غير جاهزة في هذه النسخة.', true); return; }
      button.disabled = true; setStatus(status, 'جارٍ مزامنة الصنف المحدد والتحقق من حفظه…');
      try {
        const ok = await window.v54SyncAllNow('item:' + String(id));
        if (ok !== true) throw new Error('لم تؤكد خدمة المزامنة نجاح الصنف. راجع مركز المزامنة.');
        setStatus(status, 'تمت مزامنة هذا الصنف فقط والتحقق منه.');
      } catch (e) { setStatus(status, e?.message || 'تعذرت مزامنة الصنف. بقيت التغييرات المحلية محفوظة.', true); }
      finally { button.disabled = false; }
    });
  }

  // ---------- Customer campaign deep-link: notification opens the exact sent campaign inside the app. ----------
  function campaignOverlay() {
    let overlay = $('p6-open-campaign'); if (overlay) return overlay;
    overlay = document.createElement('div'); overlay.id = 'p6-open-campaign'; overlay.hidden = true;
    overlay.innerHTML = `<article class="p6-campaign-card"><div style="display:flex;align-items:center;justify-content:space-between;gap:8px"><b style="color:#f5d76e">عروض المتميز الأصيل</b><button id="p6-campaign-close" class="p6-btn" type="button">إغلاق ×</button></div>
      <p id="p6-campaign-state" class="p6-muted" style="margin:12px 0">جارٍ تحميل العرض…</p><img id="p6-campaign-image" alt="صورة العرض" hidden><h2 id="p6-campaign-title" style="font-weight:1000;color:#fcd34d;font-size:18px;margin:8px 0"></h2><p id="p6-campaign-message" style="font-size:13px;line-height:2;color:#fff;white-space:pre-wrap"></p>
      <button id="p6-campaign-menu" class="p6-btn primary" style="width:100%;margin-top:12px" type="button">تصفح المنيو والعروض</button></article>`;
    document.body.appendChild(overlay);
    $('p6-campaign-close').addEventListener('click', () => { overlay.hidden = true; });
    $('p6-campaign-menu').addEventListener('click', () => { overlay.hidden = true; window.switchTab?.('menu'); });
    return overlay;
  }
  async function openCampaignFromUrl() {
    const url = new URL(location.href);
    if (url.searchParams.get('open') !== 'campaign') return false;
    const id = String(url.searchParams.get('campaign_id') || '');
    if (!/^[0-9a-f-]{36}$/i.test(id)) return false;
    if (campaignOpenFlight) return campaignOpenFlight;
    campaignOpenFlight = (async () => {
      const overlay = campaignOverlay(); overlay.hidden = false;
      $('p6-campaign-title').textContent = ''; $('p6-campaign-message').textContent = '';
      $('p6-campaign-image').removeAttribute('src'); $('p6-campaign-image').hidden = true;
      setStatus($('p6-campaign-state'), 'جارٍ تحميل تفاصيل الإعلان…');
      try {
        const { data, error } = await sb.functions.invoke('fcm-notifications', { body: { action: 'get_campaign', notification_id: id } });
        if (error || data?.success !== true || !data?.campaign) throw new Error(data?.error || error?.message || 'العرض غير متاح أو انتهت صلاحيته.');
        const campaign = data.campaign;
        $('p6-campaign-title').textContent = campaign.title || 'عرض جديد';
        $('p6-campaign-message').textContent = campaign.message || '';
        const img = $('p6-campaign-image');
        if (campaign.image_url && /^https:\/\//i.test(campaign.image_url)) { img.src = campaign.image_url; img.hidden = false; }
        else { img.removeAttribute('src'); img.hidden = true; }
        setStatus($('p6-campaign-state'), 'وصل إليك هذا العرض من إدارة المتميز الأصيل.');
        url.searchParams.delete('open'); url.searchParams.delete('campaign_id'); history.replaceState({}, '', url.pathname + url.search + url.hash);
      } catch (e) { setStatus($('p6-campaign-state'), e?.message || 'تعذر تحميل العرض. تحقق من الاتصال وحاول مجدداً.', true); }
      finally { campaignOpenFlight = null; }
    })();
    return campaignOpenFlight;
  }

  function ensureAll() {
    addStyles();
    if (isOwnerView() && $('tab-owner-dashboard')) {
      ensureCampaignEntry(); ensureGlobalSearch(); ensureSingleItemSync();
    }
    ensurePasskeyLockSetting();
  }
  function boot() {
    ensureAll();
    setTimeout(ensureAll, 250);
    setTimeout(ensureAll, 1200);
    setTimeout(() => runAppLockGate(), 850);
    setTimeout(() => openCampaignFromUrl().catch(() => {}), 500);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true }); else boot();
  window.addEventListener('load', () => { ensureAll(); openCampaignFromUrl().catch(() => {}); });
  document.addEventListener('v46-owner-ready', () => { ensureAll(); setTimeout(ensureAll, 250); });
  document.addEventListener('v45-owner-ready', () => { ensureAll(); setTimeout(ensureAll, 250); });
  document.addEventListener('v50-passkey-settings-updated', refreshAppLockSetting);
  window.addEventListener('pageshow', () => { ensureAll(); });
  window.P6AdminPolish = Object.freeze({ refresh: ensureAll, openCampaign: openCampaignFromUrl, runAppLockGate });
})();
