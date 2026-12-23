/* Al-Mutamayiz Al-Aseel — P9.0 cloud admin consolidation.
 * Consolidates the owner workspace on one verified cloud administration surface.
 * Preserves customer offline data/backups and all public business flows.
 */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const active = () => !!(
    $('tab-owner-dashboard')?.classList.contains('active') &&
    window.v45IsCloudOwner?.() === true &&
    window.v21OwnerIsVerified?.() === true &&
    navigator.onLine === true
  );
  const phoneKey = (value) => String(value ?? '').replace(/\D+/g, '');
  const msg = (text, error = false) => {
    try { window.AseelOperationFeedback?.[error ? 'error' : 'success']?.(text); } catch (_) {}
    window.alert(text);
  };
  const busy = new Set();
  let moving = false;
  let queued = false;
  let observer = null;
  let dashboardWrapped = false;
  let cloudCustomersSnapshot = null;
  let cloudCustomersLastLoad = 0;
  let cloudCustomersFlight = null;
  let cloudCustomersError = '';

  function ownerGuard() {
    if (active()) return true;
    msg('تتطلب هذه العملية اتصالاً بالإنترنت وجلسة المالك السحابية مع التحقق الثنائي.', true);
    return false;
  }

  function makePanel(id, title, description) {
    let panel = $(id);
    const main = $('p7-admin-main');
    if (!main) return null;
    if (!panel) {
      panel = document.createElement('section');
      panel.id = id;
      panel.className = 'p9-workspace-panel';
      panel.dir = 'rtl';
      const header = document.createElement('header');
      header.className = 'p9-workspace-panel-header';
      const h = document.createElement('h3'); h.textContent = title; header.appendChild(h);
      const p = document.createElement('p'); p.textContent = description; header.appendChild(p);
      const body = document.createElement('div'); body.className = 'p9-workspace-panel-body';
      panel.append(header, body);
    }
    if (panel.parentElement !== main) main.appendChild(panel);
    return panel;
  }

  function attachPanel(node, id, title, description) {
    if (!node || node.nodeType !== 1) return false;
    const panel = makePanel(id, title, description);
    const body = panel?.querySelector('.p9-workspace-panel-body');
    if (!body) return false;
    if (node === panel || node.contains(panel)) return false;
    if (node.parentElement !== body) body.appendChild(node);
    return true;
  }

  function firstV22CardByHeading(regex) {
    const host = $('v22-owner-tools');
    if (!host) return null;
    return [...host.querySelectorAll('.v22-admin')].find(card => regex.test(card.querySelector('h3,h4')?.textContent || '')) || null;
  }

  function consolidatePanels() {
    if (moving || !active()) return;
    const main = $('p7-admin-main');
    if (!main) return;
    moving = true;
    try {
      // Keep the device backup, but make its local-only scope explicit.
      const backup = firstV22CardByHeading(/النسخ الاحتياطي والأمان/);
      if (backup) {
        const intro = backup.querySelector('p');
        if (intro) intro.textContent = 'نسخة احتياطية لبيانات هذا الجهاز فقط. لا تستبدل نسخة Supabase ولا ترفع بيانات الجهاز تلقائياً إلى السحابة.';
        const button = backup.querySelector('button[onclick*="v23DownloadBackup"]');
        if (button) button.textContent = 'تنزيل نسخة احتياطية لهذا الجهاز';
        attachPanel(backup, 'p9-backup-panel', 'النسخة الاحتياطية المحلية', 'تنزيل نسخة بيانات الجهاز واستعادتها محلياً؛ لا تستخدم هذه الوظيفة كبديل لنسخ قاعدة Supabase.');
      }

      const itemEditorCard = $('new-item-name')?.closest('.bg-black');
      if (itemEditorCard) attachPanel(itemEditorCard, 'p9-menu-editor-panel', 'المنيو وإنشاء الأصناف', 'إضافة صنف وتعديل اسمه وسعره ووصفه وصورته وإيقافه من السحابة.');

      const customersCard = $('owner-customers-list')?.closest('.bg-black');
      if (customersCard) attachPanel(customersCard, 'p9-customers-panel', 'حسابات العملاء والنقاط', 'إدارة حسابات العملاء المرتبطة بالسحابة ونقاطهم وطلبات الاستبدال. السجلات المحلية محفوظة ولا تظهر كحسابات سحابية.');

      const passwordCard = $('old-owner-pass')?.closest('.bg-black');
      if (passwordCard) attachPanel(passwordCard, 'p9-auth-settings-panel', 'المصادقة وكلمة مرور المالك', 'تغيير كلمة مرور حساب Supabase للمالك. تظل المصادقة الثنائية مطلوبة للعمليات الحساسة.');

      const orderFeedbackCard = $('owner-orders-v21')?.closest('.v21-section');
      if (orderFeedbackCard) attachPanel(orderFeedbackCard, 'p9-order-feedback-panel', 'طلبات العملاء والآراء', 'مراجعة الطلبات والآراء من لوحة المالك السحابية. تحديث الحالات يمر عبر إجراء AAL2 السحابي.');

      const branchCard = $('v22-branches-list')?.closest('.v22-admin');
      if (branchCard) attachPanel(branchCard, 'p9-branches-panel', 'إدارة الفروع', 'إنشاء الفروع وتعديلها وإيقافها وإعادة تفعيلها في السحابة. لا يفتح التعديل فرعاً مغلقاً تلقائياً.');

      const botCard = $('v22-training-list')?.closest('.v22-admin');
      if (botCard) attachPanel(botCard, 'p9-bot-panel', 'تدريب المساعد', 'إدارة أسئلة المساعد وإجاباته. تُحفظ التغييرات وفق حالة اتصال السحابة.');

      const branchOrders = $('v22-orders-list')?.closest('.v22-admin');
      if (branchOrders) attachPanel(branchOrders, 'p9-branch-orders-panel', 'الطلبات حسب الفرع', 'عرض الطلبات التابعة لكل فرع ومتابعة حالاتها من خلال مسار حالة الطلب المحمي.');

      const workers = $('v24-worker-admin');
      if (workers) attachPanel(workers, 'p9-workers-panel', 'إدارة العمال', 'حسابات العمال وربطها بالفروع وصلاحيات تسجيل الدخول.');

      const wallets = $('v46-wallet-manager');
      if (wallets) attachPanel(wallets, 'p9-wallets-panel', 'محافظ الفروع ووسائل الدفع', 'إدارة المحافظ ووسائل الدفع المستخدمة في واجهة العملاء.');

      // The old cloud-login/sync card duplicates the unified Auth gate and V546 sync center.
      const duplicateCloudCard = firstV22CardByHeading(/الرمز السحابي والمزامنة/);
      if (duplicateCloudCard) {
        duplicateCloudCard.hidden = true;
        duplicateCloudCard.setAttribute('aria-hidden', 'true');
        duplicateCloudCard.dataset.p9DuplicateAuth = '1';
      }

      // Empty wrappers created by V56 are hidden after their real cards are moved to P9 panels.
      const v56group = $('v56-branch-management');
      const content = $('v56-branch-management-content');
      if (v56group && content && !content.querySelector('.v22-admin,#v46-wallet-manager,#v24-worker-admin')) {
        v56group.hidden = true;
        v56group.dataset.p9HiddenWorkspace = 'true';
      }
      const tools = $('v22-owner-tools');
      if (tools && !tools.querySelector('.v22-admin:not([hidden])')) {
        tools.hidden = true;
        tools.dataset.p9HiddenWorkspace = 'true';
      }

      // Remove duplicate floating/old drawers and the old horizontal quick nav; P7 is the sole admin nav.
      ['v46-owner-float', 'v56-owner-drawer-open', 'v56-owner-drawer', 'v46-owner-section-nav'].forEach(id => $(id)?.remove());
      const landingActions = $('v46-owner-landing')?.querySelector('.v46-owner-actions');
      if (landingActions) landingActions.hidden = true;
    } finally { moving = false; }
  }

  async function refreshCloudCustomers(force = false) {
    if (!active()) return false;
    if (cloudCustomersFlight) return cloudCustomersFlight;
    if (!force && cloudCustomersSnapshot !== null && Date.now() - cloudCustomersLastLoad < 60000) return true;
    if (typeof window.v21OwnerRequest !== 'function') { cloudCustomersError = 'موصل قراءة العملاء السحابي غير متاح.'; renderCloudCustomers(); return false; }
    cloudCustomersFlight = (async () => {
      try {
        const rows = await window.v21OwnerRequest('/rest/v1/customers?select=id,name,phone,address,points_balance,account_status,auth_user_id,lifetime_orders,discount_count,created_at,updated_at,customer_code,email,avatar_path&order=created_at.desc', { method: 'GET' });
        if (!Array.isArray(rows)) throw new Error('لم تُرجع السحابة قائمة عملاء صالحة.');
        cloudCustomersSnapshot = rows;
        cloudCustomersLastLoad = Date.now();
        cloudCustomersError = '';
        // Merge authoritative cloud fields into matching cache entries; preserve local-only and stale rows untouched.
        for (const remote of rows) {
          const id = String(remote.id || ''); if (!id) continue;
          let mirror = customersDB.find(c => String(c.cloudId || c.cloud_id || c.customer_id || '') === id);
          if (!mirror) { mirror = { id, cloudId: id }; customersDB.push(mirror); }
          Object.assign(mirror, {
            cloudId: id, name: remote.name || 'عميل', phone: remote.phone || '',
            address: remote.address || '', points_balance: Number(remote.points_balance) || 0,
            points: Number(remote.points_balance) || 0, account_status: remote.account_status || 'active',
            auth_user_id: remote.auth_user_id || null, lifetime_orders: Number(remote.lifetime_orders) || 0,
            discount_count: Number(remote.discount_count) || 0, customer_code: remote.customer_code || '',
            email: remote.email || '', avatar_path: remote.avatar_path || null,
            cloudLastConfirmedAt: new Date().toISOString()
          });
        }
        try { localStorage.setItem('almutamayiz_customers_v9', JSON.stringify(customersDB)); } catch (_) {}
        renderCloudCustomers();
        return true;
      } catch (error) {
        cloudCustomersError = error?.message || 'تعذر تحديث العملاء من السحابة.';
        renderCloudCustomers();
        return false;
      } finally { cloudCustomersFlight = null; }
    })();
    return cloudCustomersFlight;
  }

  function renderCloudCustomers() {
    const list = $('owner-customers-list');
    if (!list || !Array.isArray(customersDB)) return;
    const localCacheRows = customersDB.filter(c => c && (c.cloudId || c.cloud_id || c.customer_id));
    const sourceRows = Array.isArray(cloudCustomersSnapshot)
      ? cloudCustomersSnapshot.map(remote => {
          const id = String(remote.id || '');
          const mirror = localCacheRows.find(c => String(c.cloudId || c.cloud_id || c.customer_id || '') === id);
          return { ...(mirror || {}), ...remote, cloudId: id, points: Number(mirror?.points_balance ?? mirror?.points ?? remote.points_balance ?? 0), points_balance: Number(mirror?.points_balance ?? mirror?.points ?? remote.points_balance ?? 0) };
        })
      : localCacheRows;
    const cloud = sourceRows;
    const localCount = customersDB.length - localCacheRows.length;
    const signature = JSON.stringify({localCount, rows: cloud.map(c => [String(c.cloudId || c.cloud_id || c.customer_id),String(c.phone||''),String(c.name||''),Number(c.points_balance ?? c.points ?? 0),String(c.account_status||'active')])});
    if (list.dataset.p9RenderedSignature === signature) return;
    list.dataset.p9RenderedSignature = signature;
    list.replaceChildren();
    const note = document.createElement('p');
    note.className = 'p9-source-note';
    note.textContent = cloudCustomersError ? `تعذر تحديث قائمة العملاء من السحابة: ${cloudCustomersError}. ${localCount} سجلات محلية محفوظة ولم تُحذف.` : (cloudCustomersSnapshot === null ? `تعرض القائمة آخر سجلات العملاء المرتبطة بالسحابة في ذاكرة هذا الجهاز. يجري التحقق من أحدث البيانات. توجد ${localCount} سجلات محلية محفوظة ولم تُحذف.` : `تم تحديث ${cloud.length} حساباً من السحابة. توجد ${localCount} سجلات محلية محفوظة على هذا الجهاز فقط؛ لم تُحذف ولا تُدار من هذه القائمة حتى يتم ربطها بحساب سحابي.`);
    list.appendChild(note);
    if (!list.querySelector('#p9-customer-bulk-tools')) {
      const tools = document.createElement('div'); tools.id = 'p9-customer-bulk-tools';
      tools.style.cssText = 'display:flex;flex-wrap:wrap;gap:7px;align-items:center;padding:9px;margin:8px 0;border:1px solid #3b82f6;border-radius:12px;background:#0b1b30;color:#dbeafe';
      tools.innerHTML = '<b style="width:100%">تحديد العملاء:</b><button type="button" data-p9-select-all style="padding:8px 10px;border-radius:9px;background:#334155;color:white">تحديد الكل</button><button type="button" data-p9-suspend style="padding:8px 10px;border-radius:9px;background:#b91c1c;color:white">إيقاف المحدد</button><button type="button" data-p9-reactivate style="padding:8px 10px;border-radius:9px;background:#1d4ed8;color:white">إعادة تفعيل المحدد</button><small style="width:100%;line-height:1.8;color:#bfdbfe">الإجراء إيقاف/تفعيل آمن فقط؛ لا نحذف حسابات العملاء أو طلباتهم أو نقاطهم نهائياً.</small>';
      list.appendChild(tools);
      tools.querySelector('[data-p9-select-all]').onclick = () => list.querySelectorAll('[data-p9-customer-select]').forEach(x => x.checked = true);
      tools.querySelector('[data-p9-suspend]').onclick = () => bulkSetCustomerStatus('disabled');
      tools.querySelector('[data-p9-reactivate]').onclick = () => bulkSetCustomerStatus('active');
    }
    if (!cloud.length) {
      const empty = document.createElement('p'); empty.className = 'p9-empty';
      empty.textContent = 'لا توجد حسابات عملاء مرتبطة بالسحابة حالياً.';
      list.appendChild(empty); return;
    }
    const fragment = document.createDocumentFragment();
    for (const customer of cloud) {
      const phone = String(customer.phone || '');
      const cloudId = String(customer.cloudId || customer.cloud_id || customer.customer_id || '');
      const card = document.createElement('article'); card.className = 'p9-customer-card';
      const heading = document.createElement('div'); heading.className = 'p9-customer-heading';
      const pickWrap = document.createElement('label'); pickWrap.style.cssText = 'display:flex;align-items:center;gap:6px;flex:0 0 auto;color:#bfdbfe;font-size:11px';
      const pick = document.createElement('input'); pick.type = 'checkbox'; pick.dataset.p9CustomerSelect = cloudId; pick.setAttribute('aria-label', 'تحديد العميل ' + String(customer.name || ''));
      pick.style.cssText = 'width:20px;height:20px;accent-color:#2563eb'; pickWrap.append(pick, document.createTextNode('تحديد'));
      const identity = document.createElement('div');
      const name = document.createElement('strong'); name.textContent = String(customer.name || 'عميل');
      const tel = document.createElement('span'); tel.textContent = phone;
      const balance = document.createElement('b'); balance.textContent = `النقاط: ${Number(customer.points_balance ?? customer.points ?? 0)}`;
      identity.append(name, tel, balance); heading.append(pickWrap, identity);
      const status = String(customer.account_status || 'active');
      const statusBadge = document.createElement('span'); statusBadge.className = 'p9-customer-status';
      statusBadge.textContent = ['disabled','suspended','deleted'].includes(status) ? 'موقوف' : 'نشط';
      heading.appendChild(statusBadge); card.appendChild(heading);

      const actions = document.createElement('div'); actions.className = 'p9-customer-actions';
      const points = document.createElement('input'); points.type = 'number'; points.min = '1'; points.step = '1'; points.inputMode = 'numeric'; points.placeholder = 'عدد النقاط'; points.setAttribute('aria-label','عدد النقاط');
      const add = document.createElement('button'); add.type = 'button'; add.textContent = 'إضافة نقاط'; add.onclick = () => {
        const amount = Number(points.value); if (!Number.isSafeInteger(amount) || amount <= 0) { msg('أدخل عدداً صحيحاً موجباً للنقاط.', true); return; }
        window.ownerAdjustCustomerPointsV21?.(phone, amount);
      };
      const subtract = document.createElement('button'); subtract.type = 'button'; subtract.textContent = 'خصم نقاط'; subtract.onclick = () => {
        const amount = Number(points.value); if (!Number.isSafeInteger(amount) || amount <= 0) { msg('أدخل عدداً صحيحاً موجباً للنقاط.', true); return; }
        window.ownerAdjustCustomerPointsV21?.(phone, -amount);
      };
      const clear = document.createElement('button'); clear.type = 'button'; clear.textContent = 'تصفير الرصيد'; clear.onclick = () => window.ownerClearCustomerPointsV21?.(phone);
      const toggle = document.createElement('button'); toggle.type = 'button'; toggle.textContent = ['disabled','suspended','deleted'].includes(status) ? 'إعادة تفعيل الحساب' : 'إيقاف الحساب'; toggle.className = 'p9-danger-action';
      toggle.onclick = () => window.p9SetCustomerStatus?.(cloudId, phone, ['disabled','suspended','deleted'].includes(status) ? 'active' : 'disabled');
      actions.append(points, add, subtract, clear, toggle); card.appendChild(actions); fragment.appendChild(card);
    }
    list.appendChild(fragment);
  }

  async function bulkSetCustomerStatus(nextStatus) {
    const ids = [...document.querySelectorAll('#owner-customers-list [data-p9-customer-select]:checked')].map(x => String(x.dataset.p9CustomerSelect || '')).filter(Boolean);
    if (!ids.length) { msg('حدد عميلاً واحداً على الأقل.', true); return false; }
    if (!ownerGuard()) return false;
    if (!window.confirm((nextStatus === 'disabled' ? 'سيتم إيقاف دخول ' : 'سيتم إعادة تفعيل ') + ids.length + ' حساباً مع الاحتفاظ بالطلبات والنقاط والسجل. متابعة؟')) return false;
    let success = 0, failed = 0;
    for (const id of ids) {
      try {
        const remote = Array.isArray(cloudCustomersSnapshot) ? cloudCustomersSnapshot.find(x => String(x.id) === id) : null;
        const local = (Array.isArray(customersDB) ? customersDB : []).find(x => String(x.cloudId || x.cloud_id || x.customer_id || '') === id);
        if ((remote?.account_status || local?.account_status || 'active') === nextStatus) { success++; continue; }
        await window.v21OwnerRequest('/rest/v1/customers?id=eq.' + encodeURIComponent(id), {
          method: 'PATCH', json: { account_status: nextStatus, updated_at: new Date().toISOString() },
          headers: { Prefer: 'return=minimal' }
        });
        if (local) local.account_status = nextStatus;
        if (remote) remote.account_status = nextStatus;
        success++;
      } catch (error) { failed++; console.warn('P9 bulk customer status failed', id, error?.message || error); }
    }
    try { localStorage.setItem('almutamayiz_customers_v9', JSON.stringify(customersDB)); } catch (_) {}
    const list = $('owner-customers-list'); if (list) list.dataset.p9RenderedSignature = '';
    renderCloudCustomers();
    msg('تم تحديث ' + success + ' حساباً؛ تعذر تحديث ' + failed + '. لم تُحذف أي طلبات أو نقاط.', failed > 0);
    return failed === 0;
  }

  window.p9SetCustomerStatus = async function (cloudId, phone, nextStatus) {
    const key = 'customer-status:' + String(cloudId);
    if (busy.has(key)) return false;
    if (!ownerGuard()) return false;
    if (!cloudId || !['active','disabled'].includes(nextStatus)) return false;
    if (!window.confirm(nextStatus === 'disabled' ? 'سيتم إيقاف تسجيل دخول العميل مع الاحتفاظ بحسابه وطلباته ونقاطه. متابعة؟' : 'سيتم إعادة تفعيل حساب العميل. متابعة؟')) return false;
    busy.add(key);
    try {
      await window.v21OwnerRequest('/rest/v1/customers?id=eq.' + encodeURIComponent(String(cloudId)), {
        method: 'PATCH', json: { account_status: nextStatus, updated_at: new Date().toISOString() },
        headers: { Prefer: 'return=minimal' }
      });
      const row = (Array.isArray(customersDB) ? customersDB : []).find(c => String(c.cloudId || c.cloud_id || c.customer_id || '') === String(cloudId));
      if (row) row.account_status = nextStatus;
      try { localStorage.setItem('almutamayiz_customers_v9', JSON.stringify(customersDB)); } catch (_) {}
      if (Array.isArray(cloudCustomersSnapshot)) { const remote = cloudCustomersSnapshot.find(c => String(c.id) === String(cloudId)); if (remote) remote.account_status = nextStatus; }
      renderCloudCustomers();
      msg(nextStatus === 'disabled' ? 'تم إيقاف الحساب السحابي مع الاحتفاظ بالسجل التاريخي.' : 'تمت إعادة تفعيل الحساب السحابي.');
      return true;
    } catch (error) { msg('تعذر تحديث حالة الحساب: ' + (error?.message || 'خطأ غير معروف'), true); return false; }
    finally { busy.delete(key); }
  };

  // Preserve the historical function name so old buttons do not hard-delete customers.
  window.ownerDeleteCustomerV21 = async function (phone) {
    const wanted = phoneKey(phone);
    const customer = (Array.isArray(customersDB) ? customersDB : []).find(c => c && c.cloudId && phoneKey(c.phone) === wanted);
    if (!customer) { msg('الحساب غير مرتبط بسجل سحابي؛ لم يتم تعديل أي سجل محلي.', true); return false; }
    return await window.p9SetCustomerStatus(String(customer.cloudId), phone, 'disabled');
  };

  function wrapDashboardRenderer() {
    if (dashboardWrapped || typeof window.renderOwnerDashboard !== 'function') return;
    const original = window.renderOwnerDashboard;
    const wrapped = function () {
      const result = original.apply(this, arguments);
      try { renderCloudCustomers(); } catch (error) { console.warn('P9 cloud customer panel render postponed:', error?.message || error); }
      return result;
    };
    wrapped.__p9CloudAdminRenderer = true;
    window.renderOwnerDashboard = wrapped;
    dashboardWrapped = true;
  }

  function bindCloudItemActions() {
    const toggle = window.toggleItemAvailability;
    if (typeof toggle === 'function' && !toggle.__p9CloudOnly) {
      const wrapped = async function (id) {
        if (!ownerGuard()) return false;
        const item = (Array.isArray(appItems) ? appItems : []).find(x => String(x.id) === String(id));
        if (!item?.cloudId) { msg('هذا الصنف غير مرتبط بسجل سحابي. لن نغيّر النسخة المحلية فقط؛ اربط الصنف أولاً.', true); return false; }
        if (typeof window.v22ToggleItem !== 'function') { msg('إجراء تحديث الصنف السحابي غير متاح حالياً.', true); return false; }
        return await window.v22ToggleItem(id);
      };
      wrapped.__p9CloudOnly = true; window.toggleItemAvailability = wrapped;
    }
    const del = window.deleteMenuItem;
    if (typeof del === 'function' && !del.__p9CloudOnly) {
      const wrapped = async function (id) {
        if (!ownerGuard()) return false;
        const item = (Array.isArray(appItems) ? appItems : []).find(x => String(x.id) === String(id));
        if (!item?.cloudId) { msg('هذا الصنف غير مرتبط بسجل سحابي. لم يتم حذف أو تعديل أي بيانات محلية.', true); return false; }
        if (typeof window.v22DeleteItem !== 'function') { msg('إجراء إيقاف الصنف السحابي غير متاح حالياً.', true); return false; }
        return await window.v22DeleteItem(id); // soft-disable in Supabase; historical order lines stay intact.
      };
      wrapped.__p9CloudOnly = true; window.deleteMenuItem = wrapped;
    }
    // Keep visible wording accurate: the action is a soft-disable, not a physical delete.
    $('owner-items-manage-list')?.querySelectorAll('button[onclick^="deleteMenuItem("]').forEach(button => { button.innerHTML = 'إيقاف الصنف مع حفظ الطلبات السابقة'; });
  }

  function hideLegacyDuplicateSurfaces() {
    // This legacy customer manager contains local-only rows. Keep its cache intact, but no longer expose a second admin list.
    const oldCustomers = $('v29-owner-manager');
    if (oldCustomers) oldCustomers.remove();
    const oldLocalCustomerNote = $('p8-cloud-customer-source-note'); if (oldLocalCustomerNote) oldLocalCustomerNote.remove();
    window.addOwnerCustomerPanel = function () { return false; };
    window.v29RenderOwnerCustomers = function () { return false; };
    const float = $('v46-owner-float'); if (float) float.remove();
    const oldDrawer = $('v56-owner-drawer'); if (oldDrawer) oldDrawer.remove();
    const oldDrawerButton = $('v56-owner-drawer-open'); if (oldDrawerButton) oldDrawerButton.remove();
    const oldSectionNav = $('v46-owner-section-nav'); if (oldSectionNav) oldSectionNav.remove();
    const actions = $('v46-owner-landing')?.querySelector('.v46-owner-actions'); if (actions) actions.hidden = true;
    const duplicateBackup = $('v39-download-backup'); if (duplicateBackup) duplicateBackup.hidden = true;
    if (typeof window.v29RenderOwnerCustomers === 'function') window.v29RenderOwnerCustomers = function () { return false; };
  }

  function applyStyles() {
    if ($('p9-admin-consolidation-style')) return;
    const style = document.createElement('style'); style.id = 'p9-admin-consolidation-style';
    style.textContent = `
      .p9-workspace-panel{width:100%;min-width:0;background:#0d1726;border:1px solid rgba(212,175,55,.28);border-radius:16px;padding:14px;margin:0 0 12px;box-shadow:0 8px 22px #0003}
      .p9-workspace-panel-header{margin-bottom:12px;padding-bottom:10px;border-bottom:1px solid rgba(212,175,55,.2)}
      .p9-workspace-panel-header h3{margin:0;color:#f5d76e;font-size:15px;font-weight:950}
      .p9-workspace-panel-header p{margin:5px 0 0;color:#b8c6d8;font-size:11px;line-height:1.8}
      .p9-workspace-panel-body{display:grid;gap:10px;min-width:0}
      .p9-workspace-panel-body>.v22-admin,.p9-workspace-panel-body>.v56-owner-panel,.p9-workspace-panel-body>section{margin:0!important;width:100%;min-width:0}
      .p9-source-note{padding:9px;border:1px solid #36536f;border-radius:10px;background:#102238;color:#d6e6f5;font-size:11px;line-height:1.8;margin:0 0 8px}
      .p9-empty{padding:16px;text-align:center;color:#b8c6d8;font-size:12px}
      .p9-customer-card{padding:12px;border:1px solid #33465f;border-radius:12px;background:#101c2c;display:grid;gap:10px}
      .p9-customer-heading{display:flex;justify-content:space-between;align-items:center;gap:10px}
      .p9-customer-heading>div{display:grid;gap:3px;min-width:0}.p9-customer-heading strong{color:#fff}.p9-customer-heading span{color:#9fb0c4;font-size:11px}.p9-customer-heading b{color:#f5d76e;font-size:12px}
      .p9-customer-status{white-space:nowrap;padding:5px 8px;border-radius:9px;background:#1b334b;color:#d4e6f7!important}
      .p9-customer-actions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}
      .p9-customer-actions input{grid-column:1/-1;width:100%;background:#07111f;border:1px solid #45556d;border-radius:9px;color:#fff;padding:9px;font-size:12px}
      .p9-customer-actions button{border:1px solid #52647c;border-radius:9px;padding:8px 6px;background:#1b3550;color:#fff;font-size:11px;font-weight:850}
      .p9-customer-actions button.p9-danger-action{background:#632c32;border-color:#9a444b}
      #v22-owner-tools[data-p9-hidden-workspace="true"],#v56-branch-management[data-p9-hidden-workspace="true"]{display:none!important}
      @media(min-width:900px){.p9-customer-actions{grid-template-columns:repeat(5,minmax(0,1fr))}.p9-customer-actions input{grid-column:auto}}
    `;
    document.head.appendChild(style);
  }

  function schedule() {
    if (queued) return;
    queued = true;
    setTimeout(() => {
      queued = false;
      if (!active()) return;
      wrapDashboardRenderer();
      hideLegacyDuplicateSurfaces();
      consolidatePanels();
      bindCloudItemActions();
      renderCloudCustomers();
      if (cloudCustomersSnapshot === null || Date.now() - cloudCustomersLastLoad > 60000) refreshCloudCustomers(false);
      try { window.P7OwnerWorkspace?.refresh?.(); } catch (_) {}
    }, 100);
  }

  function boot() {
    applyStyles();
    wrapDashboardRenderer();
    schedule();
    observer = new MutationObserver((records) => {
      if (moving) return;
      const relevant = records.some(record => {
        const target = record.target?.nodeType === 1 ? record.target : record.target?.parentElement;
        return !target?.closest?.('#owner-customers-list,.p9-workspace-panel,#p7-owner-nav,#p7-admin-sidebar');
      });
      if (relevant) schedule();
    });
    observer.observe(document.body, { childList: true, subtree: true });
    document.addEventListener('v45-owner-ready', schedule);
    document.addEventListener('v46-owner-ready', schedule);
    window.addEventListener('online', schedule);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') schedule(); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();
  window.P9AdminConsolidation = Object.freeze({ refresh: schedule, renderCustomers: renderCloudCustomers, refreshCloudCustomers });
})();
