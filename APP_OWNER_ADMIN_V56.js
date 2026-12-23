/* Al-Mutamayiz Al-Aseel — V56 owner-workspace feature module, retained for compatibility in Release 55.0.0.
   The central application release is 55.0.0; this filename identifies the feature family, not a separate app build.
   One branch-management group and one source of truth for free/paid add-ons. No historical rows are deleted. */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const sb = window.supabaseClientV45 || null;
  const CACHE_KEY = 'alaseel_v56_addons_cache_v1';
  const QUEUE_KEY = 'alaseel_v56_addons_pending_v1';
  const DEFAULT_FREE = [
    'سحاوق عدني','بسباس حيمي','بسباس مكسيكي (سبايسي)','كاتشب','شطة',
    'مايونيز (ثومية)','بهارات','كمون','ملح','بسباس أحمر (بارد)','صوص'
  ];
  let catalog = { free: [], paid: [] };
  let loading = false;
  let catalogLoaded = false;
  let saving = false;
  let observersInstalled = false;
  let ownerBootQueued = false;
  const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
  }[c]));
  const idFor = () => (window.crypto?.randomUUID?.() || ('v56-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10)));
  const readJSON = (key, fallback) => { try { const v = JSON.parse(localStorage.getItem(key) || 'null'); return v ?? fallback; } catch (_) { return fallback; } };
  const writeJSON = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (_) { return false; } };
  const isLocalOwner = () => {
    try {
      return String(window.currentUser?.role || '') === 'owner' &&
        window.currentUser?.offline === true && window.v45OfflineOwnerMode === true &&
        window.sessionStorage?.getItem('v45_offline_owner_active') === '1';
    } catch (_) { return false; }
  };
  const isCloudOwner = () => {
    try { return window.v45IsCloudOwner?.() === true && navigator.onLine && !!sb; } catch (_) { return false; }
  };
  const canManage = () => isCloudOwner();
  function toast(message) { try { window.toastV46?.(message); } catch (_) {} }
  function setStatus(message, error = false) {
    const el = $('v56-addon-status');
    if (el) { el.textContent = String(message || ''); el.style.color = error ? '#fca5a5' : '#fde68a'; }
  }
  function saveCatalog() { writeJSON(CACHE_KEY, catalog); }
  function readQueue() { const q = readJSON(QUEUE_KEY, []); return Array.isArray(q) ? q : []; }
  function saveQueue(q) { writeJSON(QUEUE_KEY, q); }
  function queueRow(type, row) {
    const q = readQueue();
    const key = String(row.localKey || row.id || '');
    const i = q.findIndex(x => x.type === type && String(x.localKey || x.id || '') === key);
    const copy = { ...row, type, localKey: key };
    if (i >= 0) q[i] = copy; else q.push(copy);
    saveQueue(q);
  }
  function cleanRow(type, row) {
    const source = { ...row };
    delete source.localKey; delete source._localOnly; delete source.type;
    if (type === 'free') {
      return { ...(source.id ? { id: source.id } : {}), name: String(source.name || '').trim(), addon_group: 'free', price: 0, is_active: source.is_active !== false, sort_order: Number(source.sort_order) || 0 };
    }
    const out = { ...(source.id && !String(source.id).startsWith('local-') ? { id: Number(source.id) } : {}), name: String(source.name || '').trim(), price: Math.max(0, Math.round(Number(source.price) || 0)), is_active: source.is_active !== false, is_bag: source.is_bag !== false, sort_order: Number(source.sort_order) || 0 };
    return out;
  }
  function normalizeFree(rows) {
    return (Array.isArray(rows) ? rows : []).filter(x => x && String(x.addon_group || '') === 'free').map(x => ({
      id: String(x.id), localKey: String(x.id), name: String(x.name || '').trim(), addon_group: 'free', price: 0,
      is_active: x.is_active !== false, sort_order: Number(x.sort_order) || 0
    })).filter(x => x.id && x.name).sort((a,b) => a.sort_order-b.sort_order || a.name.localeCompare(b.name, 'ar'));
  }
  function normalizePaid(rows) {
    return (Array.isArray(rows) ? rows : []).map(x => ({
      id: x.id == null ? null : String(x.id), localKey: x.id == null ? String(x.localKey || idFor()) : String(x.id),
      name: String(x.name || '').trim(), price: Math.max(0, Math.round(Number(x.price) || 0)),
      is_active: x.is_active !== false, is_bag: x.is_bag !== false, sort_order: Number(x.sort_order) || 0
    })).filter(x => x.name).sort((a,b) => a.sort_order-b.sort_order || a.name.localeCompare(b.name, 'ar'));
  }
  function applyFreeToCustomerPicker() {
    const rows = catalog.free.filter(x => x.is_active !== false);
    const paid = catalog.paid.filter(x => x.is_active !== false).map(x => ({...x, is_active:true}));
    if (typeof window.v54SetFreeAddonCatalog === 'function') window.v54SetFreeAddonCatalog(rows);
    else window.v56FreeAddonCatalog = rows;
    if (typeof window.v41SetPaidAddons === 'function') window.v41SetPaidAddons(paid);
  }
  async function loadCatalog({ quiet = false, force = false } = {}) {
    if (loading || (catalogLoaded && !force)) return;
    loading = true;
    const cached = readJSON(CACHE_KEY, null);
    if (cached && typeof cached === 'object') {
      catalog = { free: normalizeFree(cached.free), paid: normalizePaid(cached.paid) };
      applyFreeToCustomerPicker();
    }
    if (!sb) { render(); catalogLoaded = true; if (!quiet) setStatus('خدمة Supabase غير جاهزة. تبقى بيانات الإضافات المحفوظة محلياً ظاهرة.'); loading = false; return; }
    try {
      const timeoutMs = 9000;
      const bounded = (query) => {
        try { return typeof query.abortSignal === 'function' && typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? query.abortSignal(AbortSignal.timeout(timeoutMs)) : query; }
        catch (_) { return query; }
      };
      let timeoutId;
      const timeout = new Promise((_, reject) => { timeoutId = setTimeout(() => reject(Object.assign(new Error('انتهت مهلة تحميل الإضافات. بقيت البيانات المحلية ظاهرة ويمكن متابعة استخدام لوحة الإدارة.'), { code:'OWNER_CATALOG_TIMEOUT' })), timeoutMs); });
      const reads = Promise.all([
        bounded(sb.from('menu_addons').select('id,name,addon_group,price,is_active,sort_order').eq('addon_group','free').order('sort_order',{ascending:true})),
        bounded(sb.from('menu_addons_paid').select('id,name,price,is_active,is_bag,sort_order').order('sort_order',{ascending:true}))
      ]);
      let results;
      try { results = await Promise.race([reads, timeout]); } finally { clearTimeout(timeoutId); }
      const [freeRes, paidRes] = results;
      if (freeRes.error) throw new Error('تعذر قراءة الإضافات المجانية: ' + freeRes.error.message);
      if (paidRes.error) throw new Error('تعذر قراءة الإضافات المدفوعة: ' + paidRes.error.message);
      catalog = { free: normalizeFree(freeRes.data), paid: normalizePaid(paidRes.data) };
      saveCatalog(); applyFreeToCustomerPicker(); render(); catalogLoaded = true;
      if (!quiet) setStatus('تم تحديث قائمة الإضافات من السحابة: ' + catalog.free.length + ' مجانية و' + catalog.paid.length + ' مدفوعة.');
    } catch (error) {
      render(); catalogLoaded = true;
      if (!quiet || error?.code === 'OWNER_CATALOG_TIMEOUT') setStatus((error?.message || 'تعذر تحديث الإضافات من السحابة.') + ' بقيت النسخة المحلية دون حذف، ويمكنك متابعة بقية لوحة الإدارة.', true);
    } finally { loading = false; }
  }
  function listHTML(type) {
    const rows = type === 'free' ? catalog.free : catalog.paid;
    if (!rows.length) return '<p class="v56-addon-empty">لا توجد إضافات محفوظة في هذا القسم بعد.</p>';
    return rows.map(row => {
      const key = esc(row.localKey || row.id);
      const disabled = row.is_active === false;
      return `<article class="v56-addon-row" data-v56-addon-type="${type}" data-v56-addon-key="${key}">
        <div class="v56-addon-fields">
          <label>اسم الإضافة<input data-field="name" value="${esc(row.name)}" maxlength="60" autocomplete="off"></label>
          ${type === 'paid' ? `<label>السعر بالريال<input data-field="price" type="number" min="0" step="1" value="${Number(row.price)||100}"></label><label class="v56-addon-check"><input data-field="is_bag" type="checkbox" ${row.is_bag !== false ? 'checked' : ''}> في كيس جانبي</label>` : '<span class="v56-free-price">مجانية — 0 ريال</span>'}
          <label class="v56-addon-check"><input data-field="is_active" type="checkbox" ${!disabled ? 'checked' : ''}> متاحة للعميل</label>
        </div>
        <div class="v56-addon-actions"><button type="button" data-action="save">حفظ محلي</button><button type="button" data-action="sync">مزامنة</button><button type="button" data-action="disable" class="danger">${disabled ? 'إعادة تفعيل' : 'إيقاف'}</button></div>
        <small data-row-status>${row._pending ? 'تغيير محلي ينتظر المزامنة' : disabled ? 'موقوفة — محفوظة للسجل' : 'محفوظة'}</small>
      </article>`;
    }).join('');
  }
  function render() {
    const freeHost = $('v56-free-addon-list'), paidHost = $('v56-paid-addon-list');
    if (freeHost) freeHost.innerHTML = listHTML('free');
    if (paidHost) paidHost.innerHTML = listHTML('paid');
    const count = readQueue().length;
    const q = $('v56-addon-pending'); if (q) q.textContent = String(count);
    bindRows();
  }
  function setRowValue(type, localKey, updates) {
    const arr = type === 'free' ? catalog.free : catalog.paid;
    const row = arr.find(x => String(x.localKey || x.id) === String(localKey));
    if (!row) throw new Error('لم نعثر على الإضافة المحددة. حدّث القائمة وحاول مرة أخرى.');
    const name = String(updates.name ?? row.name).trim();
    if (!name) throw new Error('اسم الإضافة مطلوب.');
    row.name = name;
    row.is_active = updates.is_active == null ? row.is_active !== false : !!updates.is_active;
    row.sort_order = Number.isInteger(Number(updates.sort_order)) ? Number(updates.sort_order) : (Number(row.sort_order)||0);
    if (type === 'paid') {
      const price = Number(updates.price ?? row.price);
      if (!Number.isInteger(price) || price < 0 || price > 1000000) throw new Error('أدخل سعراً صحيحاً.');
      row.price = price;
      row.is_bag = updates.is_bag == null ? row.is_bag !== false : !!updates.is_bag;
    } else { row.price = 0; row.addon_group = 'free'; }
    row._pending = true;
    queueRow(type, row); saveCatalog(); applyFreeToCustomerPicker(); render();
    return row;
  }
  function readFields(article) {
    const get = (name) => article.querySelector(`[data-field="${name}"]`);
    return {
      name: get('name')?.value || '',
      price: get('price')?.value,
      is_bag: get('is_bag')?.checked,
      is_active: get('is_active')?.checked
    };
  }
  function findRow(type, key) {
    return (type === 'free' ? catalog.free : catalog.paid).find(x => String(x.localKey || x.id) === String(key));
  }
  async function syncOne(type, key) {
    if (!isCloudOwner()) throw new Error('للمزامنة افتح دخول المالك السحابي أولاً. التغيير المحلي محفوظ ولم يضع.');
    const row = findRow(type, key); if (!row) throw new Error('الإضافة غير موجودة في القائمة.');
    const table = type === 'free' ? 'menu_addons' : 'menu_addons_paid';
    const payload = cleanRow(type, row);
    let result;
    if (type === 'paid' && (!row.id || String(row.id).startsWith('local-'))) {
      const columns = type === 'free' ? 'id,name,addon_group,price,is_active,sort_order' : 'id,name,price,is_active,is_bag,sort_order';
      const { data, error } = await sb.from(table).insert(payload).select(columns).single();
      if (error) throw error; result = data;
      row.id = String(data.id); row.localKey = row.id;
    } else {
      const { data, error } = await sb.from(table).upsert(payload, { onConflict: 'id' }).select().single();
      if (error) throw error; result = data;
    }
    row._pending = false;
    const q = readQueue().filter(x => !(x.type === type && String(x.localKey || x.id) === String(key)));
    saveQueue(q); saveCatalog();
    await loadCatalog({ quiet: true, force: true });
    return result;
  }
  async function syncAll() {
    if (saving) return true;
    if (!isCloudOwner()) { setStatus('التغييرات محفوظة على هذا الجهاز. سجّل دخول المالك السحابي لمزامنتها مع الجميع.', true); return false; }
    const q = readQueue();
    if (!q.length) return true; // Differential sync: no pending add-on edits means no table read.
    saving = true; lock(true); setStatus('جارٍ مزامنة الإضافات التي تغيرت فقط…');
    try {
      for (const item of q) await syncOne(item.type, item.localKey || item.id);
      setStatus('تمت مزامنة الإضافات المعدّلة وإعادة التحقق منها.');
      return true;
    } catch (error) { setStatus((error?.message || 'تعذرت مزامنة بعض الإضافات. بقيت في قائمة الانتظار.') , true); return false; }
    finally { saving = false; lock(false); render(); }
  }
  function lock(value) { document.querySelectorAll('#v56-addons-manager button').forEach(b => { if (!b.dataset.always) b.disabled = !!value; }); }
  function add(type) {
    if (!canManage()) { toast('إدارة الإضافات متاحة للمالك فقط.'); return; }
    const input = $(type === 'free' ? 'v56-new-free-name' : 'v56-new-paid-name');
    const name = String(input?.value || '').trim();
    if (!name) { setStatus('اكتب اسم الإضافة أولاً.', true); input?.focus(); return; }
    const arr = type === 'free' ? catalog.free : catalog.paid;
    if (arr.some(x => x.name.toLocaleLowerCase('ar') === name.toLocaleLowerCase('ar'))) { setStatus('هذه الإضافة موجودة بالفعل في القسم نفسه.', true); return; }
    const row = type === 'free'
      ? { id: idFor(), localKey: '', name, addon_group: 'free', price: 0, is_active: true, sort_order: arr.length + 1, _pending: true }
      : { id: null, localKey: 'local-' + idFor(), name, price: Math.max(0, Math.round(Number($('v56-new-paid-price')?.value) || 100)), is_active: true, is_bag: $('v56-new-paid-bag')?.checked !== false, sort_order: arr.length + 1, _pending: true };
    if (type === 'free') row.localKey = row.id;
    arr.push(row); queueRow(type, row); saveCatalog(); applyFreeToCustomerPicker(); render();
    if (input) input.value = '';
    setStatus('أُضيفت الإضافة محلياً. اضغط «مزامنة» بجانبها أو «مزامنة جميع الإضافات» لإرسالها إلى السحابة.');
  }
  function rowClick(event) {
    const button = event.target.closest('button[data-action]'); if (!button) return;
    const article = button.closest('[data-v56-addon-type]'); if (!article) return;
    const type = article.dataset.v56AddonType, key = article.dataset.v56AddonKey, row = findRow(type, key); if (!row) return;
    const action = button.dataset.action;
    try {
      if (action === 'save') {
        if (!canManage()) throw new Error('هذه العملية للمالك فقط.');
        setRowValue(type, key, readFields(article));
        setStatus('حُفظ التعديل محلياً. بقيت المزامنة معلّقة حتى تضغط «مزامنة».');
      } else if (action === 'disable') {
        if (!canManage()) throw new Error('هذه العملية للمالك فقط.');
        setRowValue(type, key, { ...readFields(article), is_active: row.is_active === false });
        setStatus(row.is_active ? 'تم إيقاف الإضافة محلياً دون حذفها. اضغط «مزامنة» لتطبيق ذلك على الجميع.' : 'تمت إعادة تفعيل الإضافة محلياً. اضغط «مزامنة» لتطبيق ذلك على الجميع.');
      } else if (action === 'sync') {
        button.disabled = true; button.textContent = 'جارٍ المزامنة…';
        setRowValue(type, key, readFields(article));
        syncOne(type, key).then(() => setStatus('تمت مزامنة هذه الإضافة والتحقق منها.')).catch(e => setStatus(e.message, true)).finally(render);
      }
    } catch (error) { setStatus(error?.message || 'تعذر تنفيذ العملية.', true); }
  }
  function bindRows() {
    ['v56-free-addon-list','v56-paid-addon-list'].forEach(id => $(id)?.querySelectorAll('article').forEach(a => { if (!a.dataset.bound) { a.dataset.bound='1'; a.addEventListener('click', rowClick); } }));
  }
  function ensurePanel() {
    const host = $('tab-owner-dashboard'); if (!host) return null;
    let panel = $('v56-addons-manager'); if (panel) return panel;
    panel = document.createElement('section'); panel.id = 'v56-addons-manager'; panel.className = 'v56-owner-panel'; panel.dir = 'rtl';
    panel.innerHTML = `<header><div><h3>🧂 إدارة الإضافات</h3><p>قائمة موحدة للإضافات المجانية والمدفوعة؛ أضف الاختيار مرة واحدة ليظهر في نافذة تجهيز الصنف.</p></div><button type="button" data-always="1" id="v56-addon-refresh">تحديث</button></header>
      <section class="v56-addon-type"><h4>الإضافات المجانية</h4><p>مثل الكاتشب والشطة والسحاوق والبهارات والصوصات. تظهر مباشرة عند تجهيز الصنف.</p><div class="v56-addon-new"><input id="v56-new-free-name" maxlength="60" placeholder="اسم الإضافة المجانية"><button type="button" id="v56-add-free">إضافة</button></div><div id="v56-free-addon-list"></div></section>
      <section class="v56-addon-type"><h4>الإضافات المدفوعة</h4><p>السعر الافتراضي 100 ريال. يمكنك تحديد إن كانت توضع في كيس جانبي أو مع الطلب.</p><div class="v56-addon-new"><input id="v56-new-paid-name" maxlength="60" placeholder="اسم الإضافة المدفوعة"><input id="v56-new-paid-price" type="number" min="0" value="100" aria-label="سعر الإضافة"><label><input id="v56-new-paid-bag" type="checkbox" checked> في كيس</label><button type="button" id="v56-add-paid">إضافة</button></div><div id="v56-paid-addon-list"></div></section>
      <footer><span>التغييرات المعلقة: <b id="v56-addon-pending">0</b></span><button type="button" id="v56-sync-all-addons">مزامنة جميع الإضافات</button></footer><p id="v56-addon-status" role="status" aria-live="polite"></p>`;
    const tools = $('v22-owner-tools');
    if (tools?.parentElement === host) tools.insertAdjacentElement('afterend', panel); else host.appendChild(panel);
    $('v56-add-free').onclick = () => add('free'); $('v56-add-paid').onclick = () => add('paid');
    $('v56-sync-all-addons').onclick = syncAll; $('v56-addon-refresh').onclick = () => loadCatalog({force:true});
    panel.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('input')) e.preventDefault(); });
    return panel;
  }
  function hideLegacyDuplicates() {
    document.querySelectorAll('#v22-owner-tools button, #v22-items-list button, .v24-flavor-btn, [data-v27-flavors]').forEach(button => {
      const onclick = button.getAttribute('onclick') || '';
      const label = button.textContent || '';
      if (/v22(Add|Edit|Delete)Flavor|v24(Add|Edit|Toggle)Flavor/.test(onclick) || /إضافة نكهة|تعديل نكهة|حذف نكهة|نكهات/.test(label) || button.classList.contains('v24-flavor-btn') || button.hasAttribute('data-v27-flavors')) button.remove();
    });
    const legacyFlavorSection = $('v22-flavors-list')?.closest('.v22-admin'); if (legacyFlavorSection) legacyFlavorSection.style.display = 'none';
    const legacy = $('v41-paid-owner-box'); if (legacy) legacy.style.display = 'none';
    const cartStation = $('v22-station'); if (cartStation) cartStation.remove();
    // Keep the customer's product-flavor heading intact; only owner-side legacy duplicates are hidden.
  }
  async function runQuickSync(scope, button) {
    const panel = $('v56-quick-sync-panel');
    const status = $('v56-quick-sync-status');
    const buttons = panel ? [...panel.querySelectorAll('button[data-sync-scope]')] : [];
    const say = (message, bad = false) => { if (status) { status.textContent = message; status.style.color = bad ? '#fca5a5' : '#fde68a'; } };
    if (!isCloudOwner()) { say('افتح دخول المالك السحابي أولاً. لا تُحذف التعديلات المحلية.', true); return; }
    if (saving) { say('توجد عملية مزامنة أخرى قيد التنفيذ. انتظر اكتمالها أو ألغها من لوحة العملية.', true); return; }
    if (typeof window.v54SyncAllNow !== 'function') { say('خدمة المزامنة غير متاحة في هذه اللحظة.', true); return; }
    const oldLabel = button?.textContent || '';
    const feedback = window.AseelOperationFeedback;
    buttons.forEach(b => { b.disabled = true; });
    if (button) button.textContent = 'جارٍ المزامنة…';
    say('جارٍ فحص التغييرات الجديدة وإرسال المحدد فقط…');
    feedback?.begin('جارٍ مزامنة البيانات المحددة مع السحابة…');
    let feedbackFinished = false;
    let timer;
    try {
      const result = await Promise.race([
        Promise.resolve().then(() => window.v54SyncAllNow(scope)),
        new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('استغرقت العملية أكثر من 60 ثانية. لم يُحذف أي تغيير محلي؛ أعد المحاولة بعد فحص الاتصال.')), 60000); })
      ]);
      if (result !== true) throw new Error('لم تؤكد خدمة المزامنة اكتمال جميع التغييرات. راجع رسالة مركز المزامنة؛ تبقى العناصر غير المرسلة محفوظة على الجهاز.');
      if (scope === 'images' || scope === 'menu') { window.renderHomeItems?.(); window.renderMenu?.(); }
      const message = scope === 'images' ? 'تمت مزامنة الصور المحددة فقط.' : scope === 'menu' ? 'تمت مزامنة الأصناف المحددة فقط.' : scope === 'text' ? 'تمت مزامنة فروق النصوص والصفحات.' : scope === 'addons' ? 'تمت مزامنة الإضافات التي تغيرت فقط.' : scope === 'wallets' ? 'تمت مزامنة المحافظ المحددة فقط.' : scope === 'branches' ? 'تمت مزامنة الفروع والدوام فقط.' : 'اكتملت مزامنة الفروق الجديدة فقط دون إعادة تحميل التطبيق كاملاً.';
      say(message); feedback?.success(message); feedbackFinished = true;
    } catch (error) { const message=error?.message || 'تعذرت المزامنة. بقيت التغييرات المحلية محفوظة.'; say(message, true); feedback?.error('تعذر إكمال المزامنة: '+message); feedbackFinished = true; }
    finally { if (timer) clearTimeout(timer); if(!feedbackFinished)feedback?.hide(); buttons.forEach(b => { b.disabled = false; }); if (button) button.textContent = oldLabel; }
  }
  function ensureQuickSyncPanel() {
    const host = $('tab-owner-dashboard'); if (!host) return null;
    let panel = $('v56-quick-sync-panel'); if (panel) return panel;
    panel = document.createElement('section'); panel.id = 'v56-quick-sync-panel'; panel.className = 'v56-owner-panel'; panel.dir = 'rtl';
    panel.innerHTML = `<header><div><h3>🔄 المزامنة السريعة</h3><p>كل زر يرسل التغييرات المعلقة بأمان، ثم يعيد قراءة القسم المطلوب من السحابة. لا تُحذف البيانات القديمة.</p></div></header>
      <div class="v56-quick-sync-grid">
        <button type="button" data-sync-scope="images">🖼️ مزامنة الصور الرئيسية</button>
        <button type="button" data-sync-scope="menu">🍽️ مزامنة الأصناف والمنيو</button>
        <button type="button" data-sync-scope="text">📝 مزامنة النصوص والصفحات</button>
        <button type="button" data-sync-scope="addons">🥫 مزامنة الإضافات والنكهات</button>
        <button type="button" data-sync-scope="branches">🏪 مزامنة الفروع والدوام</button>
        <button type="button" data-sync-scope="wallets">💳 مزامنة المحافظ</button>
        <button type="button" data-sync-scope="all">☁️ مزامنة الكل — الفروق الجديدة فقط</button>
      </div><p id="v56-quick-sync-status" role="status" aria-live="polite">اختر القسم بعد حفظ تعديلاتك. المزامنة تتطلب اتصالاً ودخول المالك السحابي.</p>`;
    const anchor = $('v546-cloud-sync-center') || $('v56-addons-manager') || $('v22-owner-tools');
    if (anchor?.parentElement === host) anchor.insertAdjacentElement('afterend', panel); else host.appendChild(panel);
    panel.querySelectorAll('button[data-sync-scope]').forEach(b => b.addEventListener('click', () => runQuickSync(b.dataset.syncScope, b)));
    return panel;
  }
  const NAV_GROUPS = [
    { title:'الرئيسية والطلبات', items:[['owner-orders-v21','الطلبات وإدارة الحالات'],['v22-orders-list','طلبات الفروع'],['owner-feedback-v21','آراء العملاء']] },
    { title:'إدارة الفروع', items:[['v56-branch-management','الفروع والمحافظ والعاملون']] },
    { title:'المنيو والإضافات والمحتوى', items:[['v22-owner-tools','إدارة الأصناف'],['v56-addons-manager','الإضافات المجانية والمدفوعة'],['v46-content-manager','الصور والنصوص وصفحات من نحن والتواصل'],['v22-training-list','تدريب الروبوت']] },
    { title:'الإشعارات والعروض', items:[['v46-fcm-owner-section','إشعارات الطلبات والعروض الخارجية']] },
    { title:'التشغيل والمزامنة', items:[['v47-hours-panel','الدوام العادي ونهار رمضان'],['v56-quick-sync-panel','مزامنة الصور والأصناف والنصوص'],['v546-cloud-sync-center','المزامنة والنسخ الاحتياطي']] },
    { title:'الإصدارات والأمان والتشغيل', items:[['v56-release-section','إدارة الإصدارات وروابط التحميل'],['v55-handbook-sections','دليل التشغيل والعمل'],['v46-settings-passkey','الإعدادات العامة والأذونات']] }
  ];
  function findReleaseSection() {
    const input = $('owner-release-app-name-v21');
    if (!input) return null;
    return input.closest('.v21-section') || input.closest('section') || input.parentElement;
  }
  function groupBranches() {
    const host = $('tab-owner-dashboard'); if (!host) return;
    const headings = [...host.querySelectorAll('h3,h4')];
    const branchHeading = headings.find(h => /إدارة الفروع/.test(h.textContent || ''));
    let branchPanel = branchHeading?.closest('.v22-admin') || $('v22-branches-list')?.closest('.v22-admin');
    const wallets = $('v46-wallet-manager'), workers = $('v24-worker-admin');
    if (!branchPanel && !wallets && !workers) return;
    let group = $('v56-branch-management');
    if (!group) {
      group = document.createElement('section'); group.id = 'v56-branch-management'; group.className = 'v56-owner-panel'; group.dir = 'rtl';
      group.innerHTML = '<header><div><h3>🏬 إدارة الفروع</h3><p>الفروع والمحافظ والعاملون في مكان واحد. أنشئ الفرع أولاً، ثم اربط المحافظ والعاملين به.</p></div></header><div id="v56-branch-management-content"></div>';
      const anchor = $('v56-addons-manager') || $('v22-owner-tools') || $('v46-owner-landing');
      if (anchor?.parentElement === host) anchor.insertAdjacentElement('afterend', group); else host.appendChild(group);
    }
    const content = $('v56-branch-management-content');
    [branchPanel, wallets, workers].forEach(node => { if (node && content && node !== group && !group.contains(node)) content.appendChild(node); });
  }
  function ensureDrawer() {
    const panel = $('tab-owner-dashboard'); if (!panel || !$('v46-owner-landing')) return;
    // P7 is the canonical grouped sidebar. Do not create the retired V56 drawer beside it.
    if (window.P7OwnerWorkspace || $('p7-admin-sidebar')) {
      $('v56-owner-drawer-open')?.remove();
      $('v56-owner-drawer')?.remove();
      return;
    }
    let button = $('v56-owner-drawer-open');
    if (!button) {
      button = document.createElement('button'); button.id = 'v56-owner-drawer-open'; button.type = 'button'; button.textContent = '☰ القائمة الإدارية';
      button.style.cssText = 'position:sticky;top:8px;z-index:80;display:block;width:100%;padding:11px;margin:8px 0;background:#17243a;border:1px solid #d4af37;border-radius:12px;color:#f5d76e;font-weight:1000;text-align:right';
      $('v46-owner-landing').insertAdjacentElement('afterend', button);
      button.onclick = () => $('v56-owner-drawer')?.classList.add('open');
    }
    let drawer = $('v56-owner-drawer');
    if (!drawer) {
      drawer = document.createElement('div'); drawer.id = 'v56-owner-drawer'; drawer.dir = 'rtl';
      drawer.innerHTML = '<div class="v56-owner-drawer-backdrop" data-close></div><aside class="v56-owner-drawer-panel"><header><b>إدارة المتميز الأصيل</b><button type="button" data-close aria-label="إغلاق القائمة">×</button></header><nav id="v56-owner-drawer-items"></nav><p>كل القوائم خاصة بالمالك. التعديلات التي تحتاج السحابة تعرض حالة المزامنة بوضوح.</p></aside>';
      document.body.appendChild(drawer);
      drawer.querySelectorAll('[data-close]').forEach(x => x.addEventListener('click', () => drawer.classList.remove('open')));
    }
    const nav = $('v56-owner-drawer-items');
    if (nav && nav.dataset.built !== '1') {
      nav.dataset.built = '1';
      nav.innerHTML = NAV_GROUPS.map(g => '<section><h4>' + esc(g.title) + '</h4>' + g.items.map(([id,label]) => '<button type="button" data-target="' + esc(id) + '">' + esc(label) + '</button>').join('') + '</section>').join('');
      nav.querySelectorAll('button[data-target]').forEach(b => b.addEventListener('click', () => {
        const id = b.dataset.target;
        let target = $(id);
        if (id === 'v56-release-section') target = findReleaseSection() || $('v27-platform-releases');
        if (id === 'v46-settings-passkey') { drawer.classList.remove('open'); window.v45OpenSettings?.(); setTimeout(() => $('v46-settings-passkey')?.scrollIntoView({behavior:'smooth',block:'start'}), 180); return; }
        if (target) { drawer.classList.remove('open'); target.scrollIntoView({behavior:'smooth',block:'start'}); }
        else { setStatus('سيظهر هذا القسم بعد تحميل لوحة الإدارة.'); drawer.classList.remove('open'); }
      }));
    }
  }
  function ownerBoot() {
    if (!canManage()) return;
    const panel = $('tab-owner-dashboard'); if (!panel) return;
    if (ownerBootQueued) return;
    ownerBootQueued = true;
    setTimeout(() => {
      ownerBootQueued = false;
      if (!canManage() || !$('tab-owner-dashboard')) return;
      ensurePanel(); hideLegacyDuplicates(); groupBranches(); ensureQuickSyncPanel(); ensureDrawer();
      const legacyNav = $('v46-owner-section-nav'); if (legacyNav) legacyNav.style.display = 'none';
      loadCatalog({quiet:true});
    }, 0);
  }
  function installObservers() {
    if (observersInstalled) return; observersInstalled = true;
    // Do not observe the whole dashboard: ownerBoot mutates it, which used to retrigger itself indefinitely.
    document.addEventListener('v46-owner-ready', ownerBoot, { once:false });
    document.addEventListener('v45-owner-ready', ownerBoot, { once:false });
  }
  window.v56SyncQueuedAddons = syncAll;
  window.v56OwnerAdminRefresh = ownerBoot;
  window.v56ReloadAddons = loadCatalog;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', installObservers, { once:true });
  else installObservers();
  window.addEventListener('online', () => { if (canManage()) loadCatalog({quiet:true,force:true}); });
})();
