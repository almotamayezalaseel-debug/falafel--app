/* Al-Mutamayiz Al-Aseel — Release 55.0.0 operational closeout runtime, retained from V54.9 lineage.
 * Local-first ordering, distinct external-intent queue, owner-only work queues,
 * lightweight owner notifications, Ramadan switch, and durable local image fallback.
 */
(function (root, doc) {
  'use strict';
  if (!root || !doc || root.__ASEEL_CLOSEOUT_V5490__) return;
  const state = root.__ASEEL_CLOSEOUT_V5490__ = {
    version: '55.0.0-final-closeout',
    tab: 'pending',
    loading: false,
    lastLoadAt: 0,
    orders: [],
    external: [],
    summary: { pending: 0, preparing: 0, delivered: 0, cancelled: 0, awaiting_confirmation: 0 },
    externalBusy: false,
    externalQueueBusy: false,
    manualEntryOpen: false,
    externalDraft: null
  };
  const $ = id => doc.getElementById(id);
  const nativeAndroid = (() => {
    try {
      return !!(root.Capacitor && root.Capacitor.isNativePlatform?.() &&
        root.Capacitor.getPlatform?.() === 'android');
    } catch (_) { return false; }
  })();
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
  const safeJson = (value, fallback) => { try { const x = JSON.parse(value); return x ?? fallback; } catch (_) { return fallback; } };
  const uuid = () => root.crypto?.randomUUID?.() || ('xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); }));
  const ownerVerified = () => {
    try { return root.navigator?.onLine === true && root.v45IsCloudOwner?.() === true && root.v21OwnerIsVerified?.() === true; }
    catch (_) { return false; }
  };
  const rpc = async (name, args = {}, owner = true) => {
    if (typeof v21RpcInternal === 'function') return await v21RpcInternal(name, args, owner);
    const client = root.supabaseClientV45;
    if (client?.rpc) { const { data, error } = await client.rpc(name, args); if (error) throw error; return data; }
    throw new Error('cloud_rpc_unavailable');
  };
  const localOrders = () => { try { return Array.isArray(ordersDB) ? ordersDB : []; } catch (_) { return []; } };
  const persistOrders = () => { try { localStorage.setItem('almutamayiz_orders_v13', JSON.stringify(localOrders())); } catch (_) {} };
  const getCart = () => { try { return root.v31V22API?.getCart?.() || (typeof cart !== 'undefined' ? cart.map(x => ({ ...x })) : []); } catch (_) { return []; } };
  const cartApi = () => root.v31V22API || null;
  const userNow = () => { try { return root.v31V22API?.getCurrentUser?.() || root.currentUser || null; } catch (_) { return root.currentUser || null; } };
  const channelLabels = { application:'داخل التطبيق', whatsapp:'واتساب', sms:'رسالة SMS', sms2:'رسالة SMS إلى الرقم الثاني', call:'اتصال هاتفي', call2:'اتصال بالرقم الثاني', email:'البريد الإلكتروني', share:'مشاركة من الهاتف', manual:'إدخال يدوي' };
  const orderStatus = row => String(row?.status || row?.status_ar || 'جديد').trim();
  const statusKey = row => {
    const s = orderStatus(row).toLowerCase();
    if (['تم التسليم','تم التوصيل','delivered'].includes(s)) return 'delivered';
    if (['ملغي','ملغى','مرفوض','cancelled','canceled'].includes(s)) return 'cancelled';
    if (['قيد التجهيز','جاهز','قيد التحضير','preparing','ready'].includes(s)) return 'preparing';
    if (row?.accepted_at || row?.acceptedAt) return 'pending';
    return 'pending';
  };
  const readExternalQueue = () => safeJson(localStorage.getItem('alaseel_v5490_external_order_outbox') || '[]', []);
  const saveExternalQueue = rows => { try { localStorage.setItem('alaseel_v5490_external_order_outbox', JSON.stringify(rows)); return true; } catch (_) { return false; } };
  const readExternalCache = () => safeJson(localStorage.getItem('alaseel_v5490_external_order_cache') || '[]', []);
  const saveExternalCache = rows => { try { localStorage.setItem('alaseel_v5490_external_order_cache', JSON.stringify(rows.slice(0, 300))); } catch (_) {} };
  const readExternalDraft = () => safeJson(localStorage.getItem('alaseel_v5490_external_order_draft') || 'null', null);
  const saveExternalDraft = row => { try { if(row) localStorage.setItem('alaseel_v5490_external_order_draft', JSON.stringify(row)); else localStorage.removeItem('alaseel_v5490_external_order_draft'); state.externalDraft=row||null; return true; } catch (_) { return false; } };

  // ---------------- Owner-only chrome and notifications ----------------
  function isOwner() { return ownerVerified(); }
  function paintOwnerChrome() {
    const owner = isOwner();
    const bell = $('owner-notification-bell');
    if (bell) { bell.hidden = !owner; bell.setAttribute('aria-hidden', owner ? 'false' : 'true'); }
    const modal = $('notif-modal');
    if (!owner && modal) { modal.classList.add('hidden'); modal.setAttribute('aria-hidden','true'); }
    if (owner && modal) { modal.removeAttribute('aria-hidden'); modal.querySelector('.bg-gradient-to-r')?.remove(); }
    $('v46-enable-push')?.closest('div.rounded-xl')?.remove();
    const badge = $('notif-badge');
    if (!owner && badge) { badge.hidden = true; badge.textContent = '0'; }
    return owner;
  }
  function setBellCount(count) {
    const bell = $('owner-notification-bell'), badge = $('notif-badge');
    const owner = isOwner();
    if (bell) bell.hidden = !owner;
    if (!badge) return;
    const n = owner ? Math.max(0, Number(count) || 0) : 0;
    badge.textContent = n > 99 ? '99+' : String(n);
    badge.hidden = !owner || n === 0;
    badge.style.display = badge.hidden ? 'none' : 'inline-flex';
  }
  function renderOwnerNotifications() {
    if (!isOwner()) { const modal = $('notif-modal'); if (modal) modal.classList.add('hidden'); return; }
    const list = $('notif-list');
    if (!list) return;
    const pending = Number(state.summary.pending) || 0;
    const prep = Number(state.summary.preparing) || 0;
    const external = Number(state.summary.awaiting_confirmation) || state.external.filter(x => x.status === 'pending_confirmation').length;
    const notices = [];
    if (pending) notices.push({ title:'طلبات جديدة', count:pending, text:'تحتاج مراجعة وقبول.' });
    if (prep) notices.push({ title:'طلبات قيد التجهيز', count:prep, text:'تابع التحضير والتوصيل.' });
    if (external) notices.push({ title:'طلبات خارجية تنتظر التأكيد', count:external, text:'راجع واتساب أو الاتصال ثم أكد بعد التحقق من التسليم.', target:'orders' });
    const redemptions = Number(state.summary.points_pending)||0;
    if (redemptions) notices.push({ title:'طلبات استبدال النقاط', count:redemptions, text:'توجد طلبات جوائز تنتظر مراجعتك.', target:'points' });
    const messages = Math.max(Number(state.summary.messages_pending)||0, (() => { try { return Array.isArray(notificationsDB) ? notificationsDB.filter(n => !n.read_at && !n.readAt).length : 0; } catch (_) { return 0; } })());
    if (messages && !((Array.isArray(notificationsDB)?notificationsDB:[]).some(n=>!n.read_at&&!n.readAt))) notices.push({ title:'رسائل وإشعارات الإدارة', count:messages, text:'توجد رسائل جديدة في قائمة إشعارات الإدارة.', target:'messages' });
    const messageRows = (() => { try { return Array.isArray(notificationsDB) ? notificationsDB.filter(n=>!n.read_at&&!n.readAt).slice(0,8) : []; } catch (_) { return []; } })();
    list.innerHTML = (notices.length ? notices.map(n => `<button type="button" data-v5490-open-orders="1" data-v5490-target="${esc(n.target||'orders')}" class="w-full text-right bg-black/50 border border-amber-500/30 p-3 rounded-xl space-y-1"><div class="flex items-center justify-between gap-2"><b class="text-white">${esc(n.title)}</b><b class="rounded-full bg-red-600 text-white min-w-7 text-center px-2 py-0.5">${n.count}</b></div><span class="text-[11px] text-gray-400">${esc(n.text)}</span></button>`).join('') : '') + messageRows.map(n=>`<article class="bg-black/50 border border-amber-500/20 p-3 rounded-xl space-y-1"><b class="text-amber-100">${esc(n.title||'رسالة إدارية')}</b><p class="text-xs text-gray-200">${esc(n.body||n.text||'')}</p><small class="text-gray-500">${esc(n.created_at||n.date||'')}</small></article>`).join('') + (!notices.length&&!messageRows.length?'<p class="text-center text-gray-300 p-4">لا توجد طلبات أو رسائل جديدة تحتاج إجراءً الآن.</p>':'');
  }
  async function refreshOwnerBadge() {
    if (!isOwner()) { setBellCount(0); return; }
    try {
      const summary = await rpc('owner_order_queue_summary_v1', {}, true);
      state.summary = { ...state.summary, ...(summary || {}) };
    } catch (_) {}
    const messages = Math.max(Number(state.summary.messages_pending)||0, (() => { try { return Array.isArray(notificationsDB) ? notificationsDB.filter(n => !n.read_at && !n.readAt).length : 0; } catch (_) { return 0; } })());
    const total = (Number(state.summary.pending) || 0) + (Number(state.summary.preparing) || 0) + (Number(state.summary.awaiting_confirmation) || 0) + (Number(state.summary.points_pending)||0) + messages;
    setBellCount(total);
    renderOwnerNotifications();
  }
  const oldToggleNotifications = root.toggleNotificationsModal;
  root.toggleNotificationsModal = function () {
    if (!isOwner()) { paintOwnerChrome(); return false; }
    const modal = $('notif-modal'); if (!modal) return false;
    modal.classList.toggle('hidden');
    if (!modal.classList.contains('hidden')) { renderOwnerNotifications(); refreshOwnerBadge().catch(() => {}); }
    return true;
  };
  try { toggleNotificationsModal = root.toggleNotificationsModal; } catch (_) {}
  root.addPublicPushControl = () => false; try { addPublicPushControl = root.addPublicPushControl; } catch (_) {}
  const oldNotifBadge = root.updateNotifBadge; if (typeof oldNotifBadge==='function'&&!oldNotifBadge.__v5490OwnerOnly) { const wrapped=function(){const r=oldNotifBadge.apply(this,arguments);paintOwnerChrome();return r;};wrapped.__v5490OwnerOnly=true;root.updateNotifBadge=wrapped;try{updateNotifBadge=wrapped;}catch(_){} }
  doc.addEventListener('click', event => {
    const button = event.target?.closest?.('[data-v5490-open-orders]');
    if (!button || !isOwner()) return;
    $('notif-modal')?.classList.add('hidden');
    root.switchTab?.('owner-dashboard');
    if (button.dataset.v5490Target === 'messages') { $('notif-modal')?.classList.remove('hidden'); renderOwnerNotifications(); return; }
    if (button.dataset.v5490Target === 'points') { const points=doc.getElementById('v27-owner-orders-reviews')||doc.getElementById('v24-points-redemption-admin'); points?.scrollIntoView?.({behavior:'smooth',block:'start'}); }
    else root.renderOwnerOrdersPanelV21?.();
  });
  const prevApplySession = root.applyUserSession;
  if (typeof prevApplySession === 'function' && !prevApplySession.__v5490OwnerChrome) {
    const wrapped = function () { const result = prevApplySession.apply(this, arguments); paintOwnerChrome(); refreshOwnerBadge().catch(() => {}); return result; };
    wrapped.__v5490OwnerChrome = true; root.applyUserSession = wrapped; try { applyUserSession = wrapped; } catch (_) {}
  }
  root.addEventListener('v46-owner-ready', () => { paintOwnerChrome(); refreshOwnerBadge().catch(() => {}); root.v45RefreshOwnerSidebar?.(); });

  // ---------------- Owner order queues ----------------
  const statusName = row => {
    const key = statusKey(row);
    if (key === 'pending') return row?.syncState === 'pending_local' ? 'محفوظ على الجهاز — لم يصل بعد' : (row?.accepted_at || row?.acceptedAt) ? 'تم استلام الطلب — بانتظار بدء التجهيز' : 'قيد الانتظار / جاري التحقق';
    if (key === 'preparing') return 'قيد التجهيز';
    if (key === 'delivered') return 'تم التوصيل';
    return 'ملغية';
  };
  const orderLabel = row => {
    const items = Array.isArray(row?.items) ? row.items : [];
    const formatItem = x => {
      const name = x.name || x.name_snapshot || x.item_name || 'صنف';
      const quantity = Number(x.quantity) || 1;
      const details = [];
      if (x.base_flavor) details.push('نكهة: ' + x.base_flavor);
      const station = Array.isArray(x.station) ? x.station.filter(Boolean).map(String) : [];
      const extras = Array.isArray(x.extras) ? x.extras.filter(a => a && Number(a.quantity) > 0).map(a => `${a.name || 'إضافة'} × ${Number(a.quantity) || 1}`) : [];
      const freeNames = new Set(extras.map(a => a.split(' × ')[0].normalize('NFKC').trim().toLocaleLowerCase()));
      const legacyFree = station.filter(name => !/^نوع السلطة[:：]/.test(name) && !freeNames.has(name.normalize('NFKC').trim().toLocaleLowerCase()));
      const uniqueFree = [...extras, ...legacyFree];
      if (uniqueFree.length) details.push('إضافات مجانية: ' + uniqueFree.join('، '));
      const prep = station.filter(name => /^نوع السلطة[:：]/.test(name));
      if (prep.length) details.push('تفاصيل التحضير: ' + prep.join('، '));
      const paid = Array.isArray(x.paid_addons) ? x.paid_addons.filter(a => a && Number(a.quantity) > 0).map(a => `${a.name || 'إضافة مدفوعة'} × ${Number(a.quantity) || 1}`) : [];
      if (paid.length) details.push('مدفوع: ' + paid.join('، '));
      const lineTotal = Number(x.line_total);
      const price = Number.isFinite(lineTotal) && lineTotal > 0 ? ` — ${lineTotal} ريال` : '';
      return `${name} × ${quantity}${details.length ? ' [' + details.join('؛ ') + ']' : ''}${price}`;
    };
    return row?.itemsSummary || items.map(formatItem).join('، ') || 'تفاصيل الطلب غير متاحة';
  };
  const amount = row => Number(row?.total ?? row?.grand_total ?? row?.total_amount ?? (Number(row?.subtotal || 0) + Number(row?.delivery_fee || 0))) || 0;
  function fulfillmentModeFor(row) {
    const stored=String(row?.fulfillment_type||row?.fulfillmentType||'').toLowerCase();
    if (stored === 'takeaway') return 'takeaway';
    if (stored === 'local') return 'local';
    if (stored === 'delivery') return 'delivery';
    const note=String(row?.customer_note||row?.notes||row?.customerNote||'');
    if (/طريقة الطلب:\s*سفري/.test(note)) return 'takeaway';
    if (/طريقة الطلب:\s*محلي/.test(note)) return 'local';
    return 'delivery';
  }
  function fulfillmentLabelFor(row) {
    const mode=fulfillmentModeFor(row);
    return mode==='takeaway'?'سفري — استلام من الفرع':mode==='local'?'محلي — داخل الفرع':'توصيل إلى العنوان';
  }
  function mapCloudOrder(row) {
    return {
      ...row,
      fulfillmentMode: fulfillmentModeFor(row),
      fulfillmentLabel: fulfillmentLabelFor(row),
      orderSource: row.order_source || 'application',
      customerName: row.customer_name || row.customerName || 'عميل',
      userPhone: row.customer_phone || row.userPhone || '',
      address: row.delivery_address || row.address || '',
      customerNote: row.customer_note || row.notes || row.customerNote || '',
      itemsSummary: orderLabel(row),
      total: amount(row),
      branchId: row.branch_id || row.branchId || '',
      branchName: row.branch_name || row.branchName || '',
      fulfillmentType: row.fulfillment_type || row.fulfillmentType || 'delivery',
      createdAt: row.created_at || row.createdAt,
      cloudReceivedAt: row.cloudReceivedAt || row.created_at || null,
      acceptedAt: row.accepted_at || row.acceptedAt,
      deliveredAt: row.deliveredAt || ((row.status === 'تم التسليم' || row.status === 'delivered') ? (row.updated_at || null) : null),
      statusHistory: Array.isArray(row.statusHistory) ? row.statusHistory : [],
      fromCloud: true,
      syncState: 'synced'
    };
  }
  const localUnsent = () => localOrders().filter(o => o && o.syncState !== 'synced' && o.fromCloud !== true);
  function ensureOrderQueueUI(host) {
    if (!host || $('v5490-order-queue')) return $('v5490-order-queue');
    const box = doc.createElement('section'); box.id = 'v5490-order-queue'; box.dir = 'rtl'; box.className = 'space-y-3';
    box.innerHTML = `<div id="v5490-daily-summary" class="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs leading-7 text-amber-100">جارٍ قراءة ملخص الطلبات…</div><div id="v5490-order-tabs" class="grid grid-cols-2 sm:grid-cols-3 gap-2"></div><div id="v5490-order-list" class="space-y-2"></div>`;
    host.replaceChildren(box);
    box.addEventListener('click', handleOwnerQueueClick);
    return box;
  }
  function renderQueueTabs() {
    const nav = $('v5490-order-tabs'); if (!nav) return;
    const pending = state.orders.filter(x => statusKey(x) === 'pending').length;
    const preparing = state.orders.filter(x => statusKey(x) === 'preparing').length;
    const delivered = state.orders.filter(x => statusKey(x) === 'delivered').length + state.external.filter(x => x.status === 'delivered').length;
    const cancelled = state.orders.filter(x => statusKey(x) === 'cancelled').length + state.external.filter(x => x.status === 'cancelled').length;
    const external = state.external.filter(x => x.status === 'pending_confirmation').length;
    const tabs = [
      ['pending','قيد الانتظار / جاري التحقق',pending],['preparing','قيد التجهيز',preparing],['delivered','تم التوصيل',delivered],['cancelled','ملغية',cancelled],['external','بانتظار التأكيد',external]
    ];
    nav.innerHTML = tabs.map(([id,label,count]) => `<button type="button" data-v5490-tab="${id}" aria-pressed="${state.tab===id?'true':'false'}" class="rounded-xl px-2 py-2.5 text-[11px] font-black border ${state.tab===id?'bg-amber-400 text-black border-amber-200':'bg-gray-900 text-white border-gray-700'}">${esc(label)} <span class="inline-flex min-w-5 justify-center rounded-full px-1 ${state.tab===id?'bg-black/15':'bg-red-700 text-white'}">${count}</span></button>`).join('');
  }
  function renderQueueList() {
    const list = $('v5490-order-list'); if (!list) return;
    renderQueueTabs();
    if (state.tab === 'external') {
      const rows = state.external.filter(x => x.status === 'pending_confirmation');
      const cards = rows.map(row => `<article class="bg-gray-900 border border-amber-500/40 rounded-xl p-3 space-y-2"><div class="flex flex-wrap items-center justify-between gap-2"><b class="text-amber-200">طلب خارجي · ${esc(row.customer_name || 'عميل')}</b><span class="text-[10px] rounded-full bg-amber-500/15 text-amber-200 px-2 py-1">${esc(channelLabels[row.source_channel] || 'مشاركة خارجية')}</span></div><b class="text-white">${Number(row.total)||0} ريال</b><p class="text-xs text-gray-300">${esc(row.customer_phone||'')} · ${esc(row.address||'')}</p><p class="text-xs text-gray-200 leading-6">${esc(orderLabel(row))}</p>${row.notes?`<p class="text-[11px] text-amber-100">ملاحظة: ${esc(row.notes)}</p>`:''}<p class="text-[10px] text-gray-500">${esc(new Date(row.created_at||Date.now()).toLocaleString('ar-YE',{timeZone:'Asia/Aden'}))} · لا نقاط قبل تأكيد المالك.</p><div class="grid grid-cols-2 gap-2"><button type="button" data-v5490-act="confirm-external" data-v5490-id="${esc(row.id)}" class="rounded-lg bg-emerald-700 text-white py-2.5 text-xs font-black">تأكيد الاستلام والتسليم</button><button type="button" data-v5490-act="cancel-external" data-v5490-id="${esc(row.id)}" class="rounded-lg bg-red-800 text-white py-2.5 text-xs font-black">إلغاء الطلب</button></div><p class="text-[10px] text-yellow-200">ضغطة واحدة بعد التأكد من التسليم الفعلي؛ عندها ينتقل الطلب إلى «تم التوصيل» وتُحتسب نقاط العميل المسجل مرة واحدة.</p></article>`).join('');
      const manualForm = state.manualEntryOpen ? `<form id="v5490-manual-external-form" class="rounded-xl border border-emerald-500/40 bg-gray-900 p-3 grid grid-cols-2 gap-2" dir="rtl"><label class="col-span-2 text-xs text-gray-300">اسم العميل<input id="v5490-ext-name" required maxlength="120" class="mt-1 w-full rounded-lg bg-gray-800 border border-gray-600 p-2 text-white" placeholder="اسم العميل"></label><label class="col-span-2 text-xs text-gray-300">رقم الهاتف مع رمز الدولة<input id="v5490-ext-phone" required inputmode="tel" class="mt-1 w-full rounded-lg bg-gray-800 border border-gray-600 p-2 text-white" placeholder="+967 7XXXXXXXX"></label><label class="text-xs text-gray-300">مصدر الطلب<select id="v5490-ext-source" class="mt-1 w-full rounded-lg bg-gray-800 border border-gray-600 p-2 text-white"><option value="whatsapp">واتساب</option><option value="call">اتصال</option><option value="sms">رسالة SMS</option><option value="manual">يدوي</option></select></label><label class="text-xs text-gray-300">رسوم التوصيل<input id="v5490-ext-fee" type="number" min="0" step="1" value="0" class="mt-1 w-full rounded-lg bg-gray-800 border border-gray-600 p-2 text-white"></label><label class="col-span-2 text-xs text-gray-300">العنوان أو موقع الاستلام<input id="v5490-ext-address" required maxlength="1000" class="mt-1 w-full rounded-lg bg-gray-800 border border-gray-600 p-2 text-white" placeholder="الحي والشارع أو استلام من الفرع"></label><label class="col-span-2 text-xs text-gray-300">الأصناف والكميات<input id="v5490-ext-items" required maxlength="1000" class="mt-1 w-full rounded-lg bg-gray-800 border border-gray-600 p-2 text-white" placeholder="فلافل × 2، بطاط × 1"></label><label class="text-xs text-gray-300">قيمة الأصناف<input id="v5490-ext-subtotal" required type="number" min="0" step="1" class="mt-1 w-full rounded-lg bg-gray-800 border border-gray-600 p-2 text-white" placeholder="0"></label><label class="text-xs text-gray-300">الإجمالي<input id="v5490-ext-total-preview" readonly class="mt-1 w-full rounded-lg bg-gray-800 border border-gray-700 p-2 text-emerald-200" value="0"></label><div class="col-span-2 grid grid-cols-2 gap-2"><button type="button" data-v5490-close-manual="1" class="rounded-lg border border-gray-600 py-2 text-gray-300 text-xs">إغلاق</button><button type="button" data-v5490-act="save-manual-external" class="rounded-lg bg-emerald-700 py-2 text-white font-black text-xs">حفظ في بانتظار التأكيد</button></div><p class="col-span-2 text-[10px] text-amber-100">لا يتحول هذا السجل إلى طلب رسمي ولا يحتسب نقاطاً قبل تأكيد التسليم من المالك.</p></form>` : '';
      list.innerHTML = `<button type="button" data-v5490-toggle-manual="1" class="w-full rounded-xl bg-emerald-700 text-white py-3 text-xs font-black">+ تسجيل طلب وارد عبر واتساب أو اتصال</button>${manualForm}${cards || '<p class="rounded-xl bg-gray-900 p-4 text-center text-gray-400">لا توجد طلبات خارجية تنتظر التأكيد.</p>'}`;
      const feeInput=$('v5490-ext-fee'),subInput=$('v5490-ext-subtotal'),preview=$('v5490-ext-total-preview');
      const updateTotal=()=>{if(preview)preview.value=String((Number(subInput?.value)||0)+(Number(feeInput?.value)||0));};
      feeInput?.addEventListener('input',updateTotal);subInput?.addEventListener('input',updateTotal);
      return;
    }
    const externalCompleted = state.external.filter(row =>
      (state.tab === 'delivered' && row.status === 'delivered') ||
      (state.tab === 'cancelled' && row.status === 'cancelled')
    ).map(row => ({ ...row, isExternal: true,
      id: row.id, status: state.tab === 'delivered' ? 'تم التسليم' : 'ملغي',
      status_ar: state.tab === 'delivered' ? 'تم التوصيل' : 'ملغي',
      order_code: 'خارجي · ' + String(row.id||'').slice(0,8),
      order_source: row.source_channel || 'share',
      customer_name: row.customer_name || 'عميل',
      customer_phone: row.customer_phone || '',
      address: row.address || '', total: amount(row),
      itemsSummary: orderLabel(row), syncState: 'synced', fromCloud: true
    }));
    const rows = [...state.orders.filter(row => statusKey(row) === state.tab), ...externalCompleted]
      .sort((a,b) => Date.parse(b.createdAt||b.created_at||0) - Date.parse(a.createdAt||a.created_at||0));
    list.innerHTML = rows.length ? rows.map(row => {
      const source = channelLabels[row.order_source || row.orderSource || (row.isExternal ? row.source_channel : 'application')] || 'التطبيق';
      const cloudOk = row.syncState === 'synced' || row.fromCloud === true || !!row.order_code;
      const key = statusKey(row);
      const proposedDeliveryFee = !row.isExternal && row.fulfillment_type === 'delivery' ? Number(row.customer_delivery_fee ?? row.delivery_fee ?? 0) : null;
      const feeReview = proposedDeliveryFee !== null ? `<div class="rounded-lg border border-amber-500/40 bg-amber-950/25 p-2 text-[11px] leading-6 text-amber-100"><b>رسوم التوصيل التي اقترحها العميل: ${proposedDeliveryFee} ريال.</b><br>لا توجد تعرفة ثابتة في التطبيق. راجع موقع العميل والمبلغ المقترح، ثم قرر قبول الطلب أو إلغاءه من أزرار الإدارة.</div>` : '';
      const actions = row.isExternal
        ? `<span class="col-span-2 text-center text-xs font-black ${key==='delivered'?'text-emerald-300':'text-red-300'}">${key==='delivered'?'تم التأكيد والتسليم من المالك.':'أُلغي الطلب الخارجي.'}${Number(row.points_awarded)>0?' · النقاط المحتسبة: '+Number(row.points_awarded):''}</span>`
        : key === 'pending'
        ? (row.accepted_at || row.acceptedAt
          ? `<button type="button" data-v5490-act="start-preparing" data-v5490-id="${esc(row.id)}" ${cloudOk?'':'disabled'} class="rounded-lg bg-amber-600 text-white py-2.5 text-xs font-black disabled:opacity-40">بدء التجهيز</button><button type="button" data-v5490-act="cancel-order" data-v5490-id="${esc(row.id)}" ${cloudOk?'':'disabled'} class="rounded-lg bg-red-800 text-white py-2.5 text-xs font-black disabled:opacity-40">إلغاء</button>`
          : `<button type="button" data-v5490-act="accept" data-v5490-id="${esc(row.id)}" ${cloudOk?'':'disabled'} class="rounded-lg bg-blue-700 text-white py-2.5 text-xs font-black disabled:opacity-40">قبول واستلام</button><button type="button" data-v5490-act="cancel-order" data-v5490-id="${esc(row.id)}" ${cloudOk?'':'disabled'} class="rounded-lg bg-red-800 text-white py-2.5 text-xs font-black disabled:opacity-40">إلغاء</button>` )
        : key === 'preparing'
          ? `<button type="button" data-v5490-act="deliver" data-v5490-id="${esc(row.id)}" class="rounded-lg bg-emerald-700 text-white py-2.5 text-xs font-black">تم التوصيل</button><button type="button" data-v5490-act="cancel-order" data-v5490-id="${esc(row.id)}" class="rounded-lg bg-red-800 text-white py-2.5 text-xs font-black">إلغاء</button>`
          : `<span class="text-xs font-black ${key==='delivered'?'text-emerald-300':'text-red-300'}">${key==='delivered'?'أُغلق الطلب وتم احتساب النقاط عند الاستحقاق.':'تم إلغاء الطلب.'}</span>`;
      const priority = ({urgent:'عاجل',fast:'سريع',normal:'عادي'})[row.priority] || row.priority || 'عادي';
      const pts = Number(row.points_awarded ?? row.earnedPoints ?? 0) || 0;
      return `<article class="bg-gray-900 border border-gray-700 rounded-xl p-3 space-y-2"><div class="flex flex-wrap items-center justify-between gap-2"><b class="text-white">${esc(row.order_code || row.order_number || row.orderNum || row.id)}</b><span class="text-[11px] text-amber-200">${esc(statusName(row))}</span></div><p class="text-[11px] text-emerald-200 font-bold">تم الإرسال عبر: ${esc(source)}</p><p class="text-xs text-gray-200">${esc(row.customer_name || row.customerName || 'عميل')} · ${esc(row.customer_phone || row.userPhone || '')}</p><p class="text-xs text-gray-300 leading-6">${esc(orderLabel(row))}</p><p class="text-[11px] text-gray-400">${esc(row.delivery_address || row.address || '')}${row.branch_name?' · '+esc(row.branch_name):''}</p><div class="flex flex-wrap gap-2 text-[10px]"><span class="rounded-lg bg-slate-700 px-2 py-1">الأولوية: ${esc(priority)}</span><span class="rounded-lg bg-slate-700 px-2 py-1">${esc(fulfillmentLabelFor(row))}</span><span class="rounded-lg bg-emerald-900 px-2 py-1">${pts} نقطة</span></div>${row.customer_note||row.customerNote?`<p class="text-[11px] text-amber-100">ملاحظات: ${esc(row.customer_note||row.customerNote)}</p>`:''}${feeReview}<div class="flex items-center justify-between border-t border-gray-700 pt-2"><b class="text-amber-300">${amount(row)} ريال</b><small class="text-gray-500">${esc(root.v54FormatOrderDateTime?.(row.created_at||row.createdAt||row.date)||'وقت وتاريخ الطلب غير متوفرين')}</small></div><div class="grid grid-cols-2 gap-2">${actions}</div>${!cloudOk?'<p class="text-[10px] text-yellow-200">هذا الطلب محفوظ محلياً فقط ولم يصل إلى السحابة بعد؛ لا يمكن قبوله من هنا.</p>':''}</article>`;
    }).join('') : '<p class="rounded-xl bg-gray-900 p-4 text-center text-gray-400">لا توجد طلبات في هذه القائمة حالياً.</p>';
  }
  function renderDailySummary() {
    const box = $('v5490-daily-summary'); if (!box) return;
    const p = Number(state.summary.pending ?? state.orders.filter(x => statusKey(x)==='pending').length) || 0;
    const g = Number(state.summary.preparing ?? state.orders.filter(x => statusKey(x)==='preparing').length) || 0;
    const e = Number(state.summary.awaiting_confirmation ?? state.external.filter(x => x.status==='pending_confirmation').length) || 0;
    const d = state.orders.filter(x=>statusKey(x)==='delivered').length + state.external.filter(x=>x.status==='delivered').length;
    const c = state.orders.filter(x=>statusKey(x)==='cancelled').length + state.external.filter(x=>x.status==='cancelled').length;
    box.textContent = `ملخص الطلبات: ${p} ينتظر المراجعة · ${g} قيد التجهيز · ${d} تم توصيله · ${c} ملغي · ${e} طلب خارجي ينتظر التأكيد. الطلبات الخارجية لا تُحسب لها نقاط قبل تأكيد التسليم من المالك.`;
  }
  function renderAllQueues() { renderDailySummary(); renderQueueList(); }
  async function loadOwnerQueues(force = false) {
    if (!isOwner() || !root.navigator.onLine) { renderAllQueues(); return false; }
    if (state.loading) return false;
    if (!force && Date.now() - state.lastLoadAt < 4500) { renderAllQueues(); return true; }
    state.loading = true;
    try {
      const [ordersRes, externalRes, summaryRes] = await Promise.all([
        rpc('owner_list_orders_with_source_v1', {}, true),
        rpc('owner_list_external_order_intents_v1', {}, true),
        rpc('owner_order_queue_summary_v1', {}, true)
      ]);
      const remoteOrders = Array.isArray(ordersRes) ? ordersRes : [];
      const byId = new Map(remoteOrders.map(row => [String(row.id), mapCloudOrder(row)]));
      for (const local of localUnsent()) if (!byId.has(String(local.id))) byId.set(String(local.id), local);
      state.orders = [...byId.values()].sort((a,b) => Date.parse(b.createdAt||b.created_at||0) - Date.parse(a.createdAt||a.created_at||0));
      state.external = Array.isArray(externalRes) ? externalRes : readExternalCache();
      state.summary = { ...state.summary, ...(summaryRes || {}) };
      saveExternalCache(state.external);
      state.lastLoadAt = Date.now();
      renderAllQueues();
      refreshOwnerBadge().catch(() => {});
      return true;
    } catch (error) {
      console.warn('V54.9 owner queue refresh:', error?.message || error);
      const cached = readExternalCache(); if (cached.length) state.external = cached;
      state.orders = [...localOrders()];
      renderAllQueues();
      const box = $('v5490-daily-summary'); if (box) box.textContent += ' · تعذر تحديث السحابة؛ المعروض من الذاكرة المحلية ولا يمثل آخر حالة مؤكدة.';
      return false;
    } finally { state.loading = false; }
  }
  async function handleOwnerQueueClick(event) {
    const toggleManual=event.target?.closest?.('[data-v5490-toggle-manual]');
    if(toggleManual){state.manualEntryOpen=!state.manualEntryOpen;renderQueueList();return;}
    const closeManual=event.target?.closest?.('[data-v5490-close-manual]');
    if(closeManual){state.manualEntryOpen=false;renderQueueList();return;}
    const tab = event.target?.closest?.('[data-v5490-tab]');
    if (tab) { state.tab = tab.dataset.v5490Tab || 'pending'; renderQueueList(); return; }
    const button = event.target?.closest?.('[data-v5490-act]'); if (!button) return;
    if (!isOwner()) { alert('هذه العملية للمالك فقط.'); return; }
    const action = button.dataset.v5490Act, id = button.dataset.v5490Id;
    if ((!id && action !== 'save-manual-external') || button.disabled) return;
    button.disabled = true;
    try {
      if (action === 'save-manual-external') {
        const customer=String($('v5490-ext-name')?.value||'').trim();
        const phoneRaw=String($('v5490-ext-phone')?.value||'').trim();
        const phone=(root.v55NormalizePhoneInput?.(phoneRaw,'v55-checkout-country')||phoneRaw).replace(/\D/g,'');
        const source=String($('v5490-ext-source')?.value||'whatsapp');
        const address=String($('v5490-ext-address')?.value||'').trim();
        const itemsText=String($('v5490-ext-items')?.value||'').trim();
        const subtotal=Number($('v5490-ext-subtotal')?.value||0);
        const fee=Number($('v5490-ext-fee')?.value||0);
        if(customer.length<2)throw new Error('اكتب اسم العميل.');
        if(!/^\d{9,15}$/.test(phone))throw new Error('رقم الهاتف غير صحيح. اكتب رمز الدولة ثم الرقم.');
        if(!address||!itemsText)throw new Error('العنوان والأصناف مطلوبان.');
        if(!Number.isSafeInteger(subtotal)||subtotal<0||!Number.isSafeInteger(fee)||fee<0||fee>100000)throw new Error('تحقق من قيمة الأصناف ورسوم التوصيل.');
        const requestId=uuid();
        const result=await rpc('create_external_order_intent_v1',{p_request_id:requestId,p_source_channel:source,p_customer_name:customer,p_customer_phone:phone,p_address:address,p_notes:'إدخال يدوي من لوحة المالك',p_items:[{name:itemsText,quantity:1,unit_price:subtotal,line_total:subtotal}],p_subtotal:subtotal,p_delivery_fee:fee,p_total:subtotal+fee,p_branch_id:null},true);
        if(!result?.success)throw new Error(result?.error||'تعذر تسجيل الطلب الخارجي.');
        state.manualEntryOpen=false;
        alert(result.duplicate?'هذا الطلب مسجل بالفعل؛ لم نكرر السجل.':'تم تسجيل الطلب الوارد في قائمة «بانتظار التأكيد». لا تُحتسب نقاط قبل تأكيد التسليم.');
      } else if (action === 'confirm-external') {
        const result = await rpc('owner_confirm_external_order_v1', { p_intent_id: id }, true);
        if (!result?.success) throw new Error(result?.error || 'external_confirmation_not_confirmed');
        alert(`تم تأكيد الطلب الخارجي. النقاط المضافة: ${Number(result.points_awarded)||0}.`);
      } else if (action === 'cancel-external') {
        if (!confirm('إلغاء طلب المشاركة الخارجية؟ لن تُضاف له نقاط.')) { button.disabled=false; return; }
        const result = await rpc('owner_cancel_external_order_intent_v1', { p_intent_id: id }, true);
        if (!result?.success) throw new Error(result?.error || 'external_cancel_not_confirmed');
      } else {
        const status = action === 'accept' ? 'received' : action === 'start-preparing' ? 'preparing' : action === 'deliver' ? 'delivered' : 'cancelled';
        const confirmText = status === 'received' ? 'قبول واستلام الطلب لدى الإدارة؟ سيظهر مؤقتاً في قائمة الانتظار حتى تضغط «بدء التجهيز».' : status === 'preparing' ? 'بدء تجهيز هذا الطلب؟' : status === 'delivered' ? 'هل تم توصيل الطلب فعلياً؟ سيحسب الخادم النقاط للعميل المسجل مرة واحدة عند الاستحقاق.' : 'إلغاء هذا الطلب؟';
        if (!confirm(confirmText)) { button.disabled=false; return; }
        const result = await rpc('owner_set_order_status_aal2_v1', { p_order_id: id, p_status: status }, true);
        const response = Array.isArray(result) ? result[0] : result;
        if (response?.success === false || response?.ok === false) throw new Error(response?.error || 'order_status_not_confirmed');
        const local = localOrders().find(x => String(x.id) === String(id));
        if (local) { local.status = status === 'received' ? 'جديد' : status === 'preparing' ? 'قيد التجهيز' : status === 'delivered' ? 'تم التسليم' : 'ملغي'; local.syncState = 'synced'; local.acceptedAt = response?.accepted_at || local.acceptedAt; local.earnedPoints = Number(response?.points_awarded) || 0; local.pointsApproved = status === 'delivered' && local.earnedPoints > 0; persistOrders(); }
        if (status === 'delivered') alert('تم تأكيد التوصيل من الخادم. النقاط المحتسبة: '+(Number(response?.points_awarded)||0)+'.');
      }
      state.lastLoadAt = 0;
      await loadOwnerQueues(true);
    } catch (error) {
      alert('لم يؤكد الخادم العملية: ' + String(error?.message || 'تعذر إكمال العملية.'));
      button.disabled = false;
    }
  }
  const oldOwnerOrdersRender = root.renderOwnerOrdersPanelV21;
  root.renderOwnerOrdersPanelV21 = function () {
    const host = $('owner-orders-v21');
    if (!host) return;
    if (!isOwner()) { host.textContent = 'تظهر قوائم الطلبات بعد التحقق من جلسة المالك السحابية.'; return; }
    ensureOrderQueueUI(host);
    renderAllQueues();
    loadOwnerQueues(false).catch(() => {});
  };
  try { renderOwnerOrdersPanelV21 = root.renderOwnerOrdersPanelV21; } catch (_) {}
  root.v5490LoadOwnerQueues = loadOwnerQueues;
  root.addEventListener('online', () => { loadExternalOutbox().catch(() => {}); loadOwnerQueues(true).catch(() => {}); });
  const realtimeClient=root.supabaseClientV45||null;
  if(realtimeClient&&typeof realtimeClient.channel==='function'&&!root.__ASEEL_V5490_EXTERNAL_REALTIME__){
    root.__ASEEL_V5490_EXTERNAL_REALTIME__=realtimeClient.channel('aseel-v5490-external-order-intents')
      .on('postgres_changes',{event:'*',schema:'public',table:'external_order_intents'},()=>{if(isOwner()){state.lastLoadAt=0;loadOwnerQueues(true).catch(()=>{});refreshOwnerBadge().catch(()=>{});}})
      .subscribe();
  }
  doc.addEventListener('v46-owner-ready', () => { state.lastLoadAt = 0; root.renderOwnerOrdersPanelV21?.(); });

  // ---------------- External order intent (never creates an ordinary orders row) ----------------
  const shopPhoneIntl = '+967734620405';
  const shopPhoneSecondaryIntl = '+967779592211';
  const channelForStorage = channel => ({call2:'call',sms2:'sms',email:'share'})[channel] || channel;
  function snapshotExternalOrder() {
    const api = cartApi(), items = getCart();
    if (root.v41HasUnmappedLegacyPaidAddons?.()) throw new Error('توجد إضافات مدفوعة قديمة لم تُطابق مع القائمة الحالية. اتصل بالإنترنت لإعادة تحميل قسم «إضافات» قبل مشاركة الطلب.');
    if (!items.length) throw new Error('السلة فارغة.');
    const name = String($('c-name')?.value || userNow()?.name || '').trim();
    const phone = String(root.v55NormalizePhoneInput?.($('c-phone')?.value || userNow()?.phone || '', 'v55-checkout-country') || '').replace(/\D/g,'');
    const fulfillmentMode = ['local','takeaway','delivery'].includes($('r7-order-fulfillment')?.value) ? $('r7-order-fulfillment').value : 'delivery';
    const localPickup = fulfillmentMode !== 'delivery';
    const context = api?.getContext?.() || {};
    const branch = context.branch || null;
    const address = localPickup ? (branch ? (fulfillmentMode==='takeaway'?'سفري — استلام من فرع: ':'محلي داخل الفرع — فرع: ')+branch.name : 'استلام محلي من الفرع المحدد') : String($('c-address')?.value || '').trim();
    const modeText = fulfillmentMode === 'takeaway' ? 'سفري — استلام من الفرع' : fulfillmentMode === 'local' ? 'محلي — داخل الفرع' : 'توصيل إلى العنوان';
    const priorityValue = ['normal','fast','urgent'].includes($('r7-order-priority')?.value) ? $('r7-order-priority').value : 'normal';
    const priorityText = ({normal:'عادي',fast:'سريع',urgent:'عاجل'})[priorityValue];
    const notes = ['طريقة الطلب: '+modeText, 'الأولوية: '+priorityText, String($('c-note-v21')?.value || '').trim()].filter(Boolean).join(' | ');
    if (!name || name.length < 2) throw new Error('اكتب اسم العميل أولاً.');
    if (!/^\d{9,15}$/.test(phone)) throw new Error('اختر الدولة واكتب رقم الهاتف بصيغة صحيحة.');
    if (!address) throw new Error('اكتب عنوان التوصيل أو اختر استلاماً محلياً.');
    const rows = api?.orderRowsSnapshot?.() || items.map(item => ({ menu_item_id:item.id, name:item.name, quantity:item.quantity, unit_price:item.price, line_total:item.price*item.quantity }));
    const cleanItems = rows.map((row, i) => {
      const line = items[i] || {};
      const station = Array.isArray(line.station) ? line.station.slice().filter(x=>/^نوع السلطة[:：]/.test(String(x||''))) : [];
      if (line.saladType && !station.some(x=>/^نوع السلطة[:：]/.test(String(x||'')))) station.push('نوع السلطة: '+line.saladType);
      return { ...row, name:line.name||row.name, quantity:Number(line.quantity)||1, base_flavor:line.baseFlavor||row.base_flavor||'', extras:Array.isArray(row.extras)?row.extras:[], station, paid_addons:[] };
    });
    // The paid catalogue is selected once in the separate menu category. Keep it at order level and attach it once to the first item for the existing RPC contract.
    const paidOrderRows = (typeof root.v41GetSelectedPaidRows==='function' ? root.v41GetSelectedPaidRows() : []).filter(x=>x&&Number(x.quantity)>0);
    if(cleanItems.length&&paidOrderRows.length)cleanItems[0].paid_addons=paidOrderRows;
    const paidOrderTotal = paidOrderRows.reduce((sum,x)=>sum+(Number(x.line_total)||0),0);
    const itemSubtotal = items.reduce((sum, item) => {
      const free = (Array.isArray(item.extras)?item.extras:[]).reduce((n,x)=>n+(Number(x.price)||0)*(Number(x.quantity)||0),0);
      const unit = (Number(item.price)||0)+(Number(item.baseFlavorPrice)||0)+free;
      return sum + unit * (Number(item.quantity)||1);
    }, 0) + paidOrderTotal;
    const fee = localPickup ? 0 : Number(String($('r7-order-delivery-fee')?.value || '0').trim());
    if (!Number.isSafeInteger(fee) || fee < 0 || fee > 100000) throw new Error('أدخل رسوم توصيل صحيحة، واكتب 0 إن كان التوصيل مجانياً.');
    const itemText = cleanItems.map((row,index) => {
      const line = items[index] || {};
      const name = row.name || line.name || 'صنف';
      const quantity = Number(row.quantity || line.quantity) || 1;
      const details = [];
      if (row.base_flavor || line.baseFlavor) details.push('نكهة: ' + (row.base_flavor || line.baseFlavor));
      const station = Array.isArray(row.station) ? row.station.filter(Boolean) : [];
      if (line.saladType && !station.some(value=>/^نوع السلطة[:：]/.test(String(value||''))&&String(value).replace(/^نوع السلطة[:：]\s*/,'').trim()===String(line.saladType).trim())) station.push('نوع السلطة: ' + line.saladType);
      const stationUnique=[...new Set(station.map(value=>String(value||'').trim()).filter(Boolean))];
      if (stationUnique.length) details.push('تفصيل التحضير: ' + stationUnique.join('، '));
      const extras = Array.isArray(row.extras) ? row.extras.filter(x=>x&&Number(x.quantity)>0).map(x=>`${x.name} × ${Number(x.quantity)||1}`) : [];
      if (extras.length) details.push('إضافات: ' + extras.join('، '));
      const paid = Array.isArray(row.paid_addons) ? row.paid_addons.filter(x=>x&&Number(x.quantity)>0).map(x=>`${x.name} × ${Number(x.quantity)||1}`) : [];
      if (paid.length) details.push('إضافات مدفوعة: ' + paid.join('، '));
      const lineTotal = Number(row.line_total) || (Number(row.unit_price)||0)*quantity;
      return `${name} × ${quantity}${details.length?' ['+details.join('؛ ')+']':''} — ${lineTotal} ريال`;
    }).join('، ');
    return { id:uuid(), source_channel:'share', customer_name:name, customer_phone:phone, address, notes, items:cleanItems, subtotal:Math.round(itemSubtotal), delivery_fee:fee, total:Math.round(itemSubtotal+fee), branch_id:branch?.id || null, localPickup, itemText };
  }
  function externalMessage(order) {
    return `طلب خارجي من المتميز الأصيل للفلافل\nالاسم: ${order.customer_name}\nرقم الهاتف: ${order.customer_phone}\nالعنوان: ${order.address}\nطريقة الاستلام: ${order.localPickup?(order.notes.includes('سفري')?'سفري — استلام من الفرع':'محلي داخل الفرع'):'توصيل إلى العنوان'}\nالأصناف: ${order.itemText}\nالمجموع: ${order.subtotal} ريال\nرسوم التوصيل: ${order.delivery_fee} ريال\nالإجمالي: ${order.total} ريال${order.notes?'\nملاحظات: '+order.notes:''}\n\nهذا الطلب بانتظار تأكيد الإدارة، ولا تُحتسب له نقاط حتى التحقق من التسليم.`;
  }
  async function queueExternalIntent(args, channel) {
    const queue = readExternalQueue();
    const fingerprint = [args.customer_phone,args.address,JSON.stringify(args.items),args.total].join('|');
    const duplicate = queue.find(x => x.fingerprint === fingerprint && Date.now() - Number(x.createdAt||0) < 120000);
    if (duplicate) { duplicate.source_channel = channel; saveExternalQueue(queue); return { ...duplicate, duplicate:true, localOnly:true }; }
    const row = { ...args, source_channel:channel, fingerprint, createdAt:Date.now(), localOnly:true };
    queue.unshift(row);
    if (!saveExternalQueue(queue)) throw new Error('لم نستطع حفظ طلب المشاركة في ذاكرة الهاتف.');
    if (!root.navigator.onLine) return row;
    try {
      const result = await rpc('create_external_order_intent_v1', {
        p_request_id:args.id,p_source_channel:channel,p_customer_name:args.customer_name,p_customer_phone:args.customer_phone,
        p_address:args.address,p_notes:args.notes,p_items:args.items,p_subtotal:args.subtotal,p_delivery_fee:args.delivery_fee,p_total:args.total,p_branch_id:args.branch_id
      }, false);
      if (!result?.success) throw new Error(result?.error || 'external_intent_not_confirmed');
      saveExternalQueue(queue.filter(x => x.id !== args.id));
      const cached = readExternalCache(); cached.unshift({ ...args, id:result.intent_id||args.id, source_channel:channel, status:'pending_confirmation', created_at:new Date().toISOString(), points_awarded:0 }); saveExternalCache(cached);
      return { ...result, ...args, source_channel:channel, localOnly:false };
    } catch (error) {
      console.warn('External intent queued for later sync:', error?.message || error);
      return row;
    }
  }
  async function loadExternalOutbox() {
    if (!root.navigator.onLine || state.externalQueueBusy) return;
    const queue = readExternalQueue(); if (!queue.length) return;
    state.externalQueueBusy = true;
    try {
      const keep = [];
      for (const row of queue) {
        try {
          const result = await rpc('create_external_order_intent_v1', {
            p_request_id:row.id,p_source_channel:row.source_channel,p_customer_name:row.customer_name,p_customer_phone:row.customer_phone,
            p_address:row.address,p_notes:row.notes,p_items:row.items,p_subtotal:row.subtotal,p_delivery_fee:row.delivery_fee,p_total:row.total,p_branch_id:row.branch_id
          }, false);
          if (!result?.success) throw new Error('not_confirmed');
          const cached = readExternalCache(); cached.unshift({ ...row, id:result.intent_id||row.id, status:'pending_confirmation', created_at:new Date(row.createdAt||Date.now()).toISOString(), points_awarded:0 }); saveExternalCache(cached);
        } catch (_) { keep.push(row); }
      }
      saveExternalQueue(keep);
      if (isOwner()) { state.lastLoadAt = 0; await loadOwnerQueues(true); }
    } finally { state.externalQueueBusy = false; }
  }
  function renderExternalDraftConfirmation() {
    const section=$('v5490-external-actions'); if(!section)return;
    const previous=$('v5490-external-draft-confirmation'); previous?.remove();
    const draft=state.externalDraft||readExternalDraft();
    if(!draft)return;
    state.externalDraft=draft;
    const panel=doc.createElement('div');panel.id='v5490-external-draft-confirmation';panel.dir='rtl';
    panel.className='rounded-xl border border-amber-400/50 bg-amber-500/10 p-3 space-y-2';
    panel.innerHTML=`<p class="text-xs text-amber-100 leading-6">جهّزنا رسالة الطلب عبر <b>${esc(channelLabels[draft.source_channel]||'المشاركة الخارجية')}</b>. بعد أن ترسلها فعلياً أو تنهي الاتصال، ارجع واضغط الزر لتسجيلها في قائمة «بانتظار التأكيد». لن تُسجّل مشاركة لم تُرسل.</p><div class="grid grid-cols-2 gap-2"><button type="button" data-v5490-confirm-external-draft="1" class="rounded-lg bg-emerald-700 text-white py-2.5 text-xs font-black">تم الإرسال — سجّل الطلب</button><button type="button" data-v5490-discard-external-draft="1" class="rounded-lg bg-gray-700 text-white py-2.5 text-xs font-black">إلغاء المسودة</button></div><p id="v5490-external-draft-status" role="status" class="text-[10px] text-gray-300"></p>`;
    section.appendChild(panel);
  }
  async function confirmExternalDraft() {
    if(state.externalBusy)return;
    const draft=state.externalDraft||readExternalDraft();if(!draft)return;
    state.externalBusy=true;
    const button=$('v5490-external-draft-confirmation')?.querySelector('[data-v5490-confirm-external-draft]');
    const status=$('v5490-external-draft-status');if(button){button.disabled=true;button.textContent='جارٍ التسجيل…';}
    if(status)status.textContent='جارٍ حفظ الطلب الخارجي في قائمته المستقلة.';
    try{
      const result=await queueExternalIntent(draft,channelForStorage(draft.source_channel));
      saveExternalDraft(null);$('v5490-external-draft-confirmation')?.remove();
      const message=result.localOnly?'تم حفظ طلب المشاركة على هذا الجهاز؛ سيصل إلى الإدارة عند عودة الاتصال.':'تم تسجيل الطلب في «بانتظار التأكيد». لا تُحتسب نقاط حتى تؤكد الإدارة التسليم.';
      alert(message);
      if(isOwner()){state.lastLoadAt=0;await loadOwnerQueues(true);}
    }catch(error){if(button){button.disabled=false;button.textContent='إعادة المحاولة';}if(status)status.textContent=error?.message||'تعذر تسجيل المشاركة. بقيت المسودة محفوظة.';}
    finally{state.externalBusy=false;}
  }
  async function sendExternalOrder(channel) {
    if (state.externalBusy) { alert('جارٍ تجهيز وسيلة أخرى. أكمل العملية الحالية أو ألغِها أولاً.'); return; }
    state.externalBusy = true;
    let popup = null;
    const launchesExternal = ['whatsapp','email','sms','sms2','call','call2'].includes(channel);
    if (launchesExternal) { try { popup = root.open('about:blank','_blank'); } catch (_) {} }
    try {
      const order=snapshotExternalOrder();
      const message=externalMessage(order);
      const methodNote='وسيلة التواصل المختارة: '+(channelLabels[channel]||'مشاركة خارجية');
      const draft={...order,notes:[order.notes,methodNote].filter(Boolean).join(' | '),source_channel:channel,preparedAt:Date.now()};
      if(channel==='whatsapp'){
        const url=`https://wa.me/967734620405?text=${encodeURIComponent(message)}`;
        if(popup){popup.opener=null;popup.location.href=url;}else root.open(url,'_blank','noopener');
      }else if(channel==='email'){
        const subject=encodeURIComponent('طلب جديد - المتميز الأصيل');
        const body=encodeURIComponent(message);
        const url=`mailto:almotamayazalaseel@gmail.com?subject=${subject}&body=${body}`;
        if(popup){popup.location.href=url;}else root.location.href=url;
      }else if(channel==='sms'||channel==='sms2'){
        const phone=channel==='sms2'?shopPhoneSecondaryIntl:shopPhoneIntl;
        const url=`sms:${phone}?body=${encodeURIComponent(message)}`;
        if(popup){popup.location.href=url;}else root.location.href=url;
      }else if(channel==='call'||channel==='call2'){
        const phone=channel==='call2'?shopPhoneSecondaryIntl:shopPhoneIntl;
        const url=`tel:${phone}`;
        if(popup){popup.location.href=url;}else root.location.href=url;
      }else if(channel==='copy'){
        try{await root.navigator.clipboard.writeText(message);}catch(_){root.prompt('انسخ تفاصيل الطلب كاملة:',message);}
      }else{
        if(typeof root.navigator.share==='function'){
          try{
            await root.navigator.share({title:'طلب المتميز الأصيل للفلافل',text:message});
            const saved=await queueExternalIntent(draft,'share');
            alert(saved.localOnly?'تمت المشاركة وحُفظ الطلب محلياً بانتظار المزامنة.':'تمت المشاركة وتسجيلها في قائمة «بانتظار التأكيد».');
            return;
          }catch(error){
            if(error?.name==='AbortError'){alert('تم إلغاء المشاركة؛ لم نسجل طلباً خارجياً.');return;}
            try{await root.navigator.clipboard.writeText(message);}catch(_){root.prompt('انسخ تفاصيل الطلب وشاركه:',message);}
          }
        }else{try{await root.navigator.clipboard.writeText(message);}catch(_){root.prompt('انسخ تفاصيل الطلب وشاركه:',message);}}
      }
      if(!saveExternalDraft(draft))throw new Error('تعذر حفظ مسودة المشاركة على الجهاز.');
      renderExternalDraftConfirmation();
      const note=(channel==='call'||channel==='call2')?'بعد انتهاء الاتصال':(channel==='sms'||channel==='sms2')?'بعد إرسال الرسالة فعلياً':'بعد إتمام الإرسال في التطبيق الخارجي';
      alert(`تم تجهيز ${channelLabels[channel]||'وسيلة التواصل'}. ${note} ارجع إلى التطبيق واضغط «تم الإرسال — سجّل الطلب». لن يظهر في قائمة الإدارة قبل هذا التأكيد.`);
    }catch(error){try{popup?.close();}catch(_){}alert(error?.message||'تعذر تجهيز تفاصيل المشاركة. بقيت السلة كما هي.');}
    finally{state.externalBusy=false;}
  }

  function openOrderMethodDialog(show = true) {
    let modal=$('v557-order-method-dialog');
    if(!modal){
      modal=doc.createElement('div');modal.id='v557-order-method-dialog';modal.dir='rtl';
      const modalEdges = nativeAndroid
        ? 'top:0;right:0;bottom:0;left:0;'
        : 'inset:0;';
      modal.style.cssText='position:fixed;'+modalEdges+'z-index:70000;background:rgba(2,6,23,.82);backdrop-filter:blur(5px);display:none;align-items:center;justify-content:center;padding:14px;overflow:auto';
      modal.innerHTML=`<section role="dialog" aria-modal="true" aria-labelledby="v557-order-method-title" style="width:min(100%,520px);max-height:92vh;overflow:auto;background:#f8faf7;color:#172d22;border:2px solid #d5b44a;border-radius:22px;padding:16px;box-shadow:0 20px 70px #0009">
        <header style="display:flex;align-items:center;justify-content:space-between;gap:10px"><div><h2 id="v557-order-method-title" style="font-size:19px;font-weight:1000;color:#075b43;margin:0">إتمام الطلب</h2><p style="font-size:11px;color:#52645a;line-height:1.8;margin:4px 0 0">اختر طريقة إبلاغ الإدارة. الطلب الخارجي يحتاج تأكيداً بعد الإرسال، والطلب داخل التطبيق يُحفظ للمزامنة.</p></div><button type="button" data-v557-close aria-label="إغلاق" style="width:38px;height:38px;border-radius:50%;background:#e5ece7;color:#164a35;font-size:23px;font-weight:900">×</button></header>
        <div style="margin-top:14px;border:1px solid #d8e3da;background:#fff;border-radius:15px;padding:12px"><h3 style="font-size:14px;font-weight:1000;color:#7c3f08;margin:0 0 5px">1. بدون إنترنت — اتصال أو رسالة نصية</h3><p style="font-size:10px;color:#64756a;line-height:1.7;margin:0 0 9px">يفتح تطبيق الهاتف. لن يصل الطلب تلقائياً إلى لوحة الإدارة؛ أكّد بعد الاتصال أو إرسال الرسالة.</p><div style="display:grid;grid-template-columns:1fr 1fr;gap:7px"><button type="button" data-v557-channel="call" style="background:#c77a13;color:#fff;border-radius:10px;padding:11px 6px;font-size:11px;font-weight:900">اتصال 734620405</button><button type="button" data-v557-channel="call2" style="background:#b45309;color:#fff;border-radius:10px;padding:11px 6px;font-size:11px;font-weight:900">اتصال 779592211</button><button type="button" data-v557-channel="sms" style="background:#475569;color:#fff;border-radius:10px;padding:11px 6px;font-size:11px;font-weight:900">SMS للرقم الأول</button><button type="button" data-v557-channel="sms2" style="background:#334155;color:#fff;border-radius:10px;padding:11px 6px;font-size:11px;font-weight:900">SMS للرقم الثاني</button></div></div>
        <div style="margin-top:10px;border:1px solid #cfe0ed;background:#fff;border-radius:15px;padding:12px"><h3 style="font-size:14px;font-weight:1000;color:#075985;margin:0 0 5px">2. عبر الإنترنت</h3><p style="font-size:10px;color:#64756a;line-height:1.7;margin:0 0 9px">اختر وسيلة التواصل، أو افتح قائمة المشاركة واختر ماسنجر أو فيسبوك أو تليجرام أو أي تطبيق متاح في هاتفك.</p><div style="display:grid;grid-template-columns:1fr 1fr;gap:7px"><button type="button" data-v557-channel="whatsapp" style="background:#15803d;color:#fff;border-radius:10px;padding:11px 6px;font-size:11px;font-weight:900">واتساب</button><button type="button" data-v557-channel="email" style="background:#2563eb;color:#fff;border-radius:10px;padding:11px 6px;font-size:11px;font-weight:900">البريد الإلكتروني</button><button type="button" data-v557-channel="share" style="grid-column:1/-1;background:#0866ff;color:#fff;border-radius:10px;padding:11px 6px;font-size:11px;font-weight:900">مشاركة إلى ماسنجر / فيسبوك / تليجرام…</button></div><p style="font-size:10px;color:#52645a;margin:7px 0 0">البريد: almotamayazalaseel@gmail.com</p></div>
        <div style="margin-top:10px;border:1px solid #b8d9c3;background:#eaf6ed;border-radius:15px;padding:12px"><h3 style="font-size:14px;font-weight:1000;color:#075b43;margin:0 0 5px">3. داخل التطبيق — الإدارة والسحابة</h3><p style="font-size:10px;color:#466052;line-height:1.7;margin:0 0 9px">يحفظ الطلب في التطبيق ويضعه في قائمة المزامنة، ثم يظهر للإدارة بعد تأكيد وصوله إلى الخادم.</p><button type="button" data-v557-channel="application" style="width:100%;background:#075b43;color:#fff;border-radius:11px;padding:13px 8px;font-size:13px;font-weight:1000">حفظ الطلب وإرساله داخل التطبيق</button></div>
        <button type="button" data-v557-close style="width:100%;margin-top:10px;padding:10px;border-radius:10px;background:#e5e7eb;color:#334155;font-size:11px;font-weight:900">العودة إلى السلة</button>
      </section>`;
      // Android 8's Chrome 69 WebView predates CSS inset shorthand support.
      // The native branch uses explicit top/right/bottom/left offsets above,
      // and mounts at the document root to keep the dialog in the WebView viewport.
      // PWA/desktop keep their existing body-mounted inset-based layout.
      if (nativeAndroid) doc.documentElement.appendChild(modal);
      else doc.body.appendChild(modal);
      modal.addEventListener('click',event=>{
        if(event.target===modal||event.target?.closest?.('[data-v557-close]')){modal.style.display='none';return;}
        const button=event.target?.closest?.('[data-v557-channel]');if(!button)return;
        const channel=button.dataset.v557Channel;modal.style.display='none';
        if(channel==='application'){
          try{root.confirmOrderV21?.();}catch(error){alert(error?.message||'تعذر إتمام الطلب داخل التطبيق.');}
        }else sendExternalOrder(channel);
      });
      doc.addEventListener('keydown',event=>{if(event.key==='Escape'&&modal.style.display!=='none')modal.style.display='none';});
    }
    if (show) {
      modal.style.display='flex';
      const first=modal.querySelector('[data-v557-channel="application"]');first?.focus({preventScroll:true});
    } else {
      modal.style.display='none';
    }
    return true;
  }
  function ensureExternalActions() {
    const cartTab=$('tab-cart'),submit=$('v41-submit-order');
    if(!cartTab||!submit)return;
    submit.textContent='إتمام الطلب';
    submit.setAttribute('aria-label','إتمام الطلب واختيار طريقة إبلاغ الإدارة');
    submit.style.setProperty('background','linear-gradient(135deg,#0b6b4b,#d2a83c)','important');
    submit.style.setProperty('background-image','linear-gradient(135deg,#0b6b4b,#d2a83c)','important');
    submit.style.setProperty('color','#fff','important');
    submit.style.setProperty('border','1px solid #d7b64c','important');
    submit.style.setProperty('font-weight','1000','important');
    submit.onclick=event=>{event?.preventDefault?.();openOrderMethodDialog();};
    let section=$('v5490-external-actions');
    if(!section){
      section=doc.createElement('section');section.id='v5490-external-actions';section.dir='rtl';
      section.className='mt-3 rounded-2xl border border-emerald-700/40 bg-emerald-950/30 p-3 space-y-2';
      section.innerHTML='<p style="margin:0;color:#466052;font-size:11px;line-height:1.8">بعد إتمام الطلب اختر طريقة التواصل. احتفظ بالسلة حتى تظهر نتيجة الحفظ، ولا تعتبر الاتصال أو المشاركة الخارجية استلاماً مؤكداً من الإدارة.</p>';
      submit.insertAdjacentElement('afterend',section);
    }
    ensureOrderMethodDialog();
  }
  function ensureOrderMethodDialog(){
    if($('v557-order-method-dialog'))return;
    // Build the dialog while keeping it hidden; never flash it during page startup.
    openOrderMethodDialog(false);
    const modal=$('v557-order-method-dialog');if(modal)modal.style.display='none';
  }
  root.sendWhatsApp = () => sendExternalOrder('whatsapp');
  try { sendWhatsApp = root.sendWhatsApp; } catch (_) {}
  root.v5490SendExternalOrder = sendExternalOrder;
  root.v557OpenOrderMethodDialog = openOrderMethodDialog;

  // ---------------- Ramadan single-toggle control ----------------
  function ensureRamadanControl() {
    if (!isOwner()) return;
    const panel = $('tab-owner-dashboard'); if (!panel || $('v5490-ramadan-toggle-card')) return;
    const header = panel.firstElementChild;
    const card = doc.createElement('section'); card.id='v5490-ramadan-toggle-card'; card.dir='rtl';
    card.style.cssText='border:1px solid #c9a227;border-radius:16px;padding:13px;background:linear-gradient(135deg,#063b2c,#0b1b18);color:#fff';
    card.innerHTML = `<div class="flex items-center gap-3"><img src="assets/ramadan/ramadan-menu-emerald-gold.webp" alt="تصميم قسم رمضان للمتميز الأصيل" loading="lazy" decoding="async" style="width:64px;height:82px;object-fit:cover;border-radius:10px;border:1px solid #d4af37"><div class="min-w-0 flex-1"><b class="text-amber-200">وضع رمضان</b><p id="v5490-ramadan-state" class="text-[11px] text-emerald-100 leading-6">جارٍ قراءة حالة القسم…</p></div></div><button type="button" id="v5490-ramadan-toggle" class="w-full mt-3 rounded-xl py-3 font-black bg-amber-400 text-black">تفعيل وضع رمضان</button><p class="text-[10px] text-emerald-100/80 mt-2">زر واحد لتشغيل أو إغلاق قسم رمضان. عند الإغلاق يعود العرض للقائمة العادية. الأسعار من بيانات الأصناف المحفوظة.</p>`;
    if (header?.insertAdjacentElement) header.insertAdjacentElement('afterend',card); else panel.prepend(card);
    const paint = () => { const on = root.v37GetRamadanDayOpen?.() === true; const btn=$('v5490-ramadan-toggle'), status=$('v5490-ramadan-state'); if(btn){btn.textContent=on?'إيقاف وضع رمضان':'تفعيل وضع رمضان';btn.style.background=on?'#991b1b':'#fbbf24';btn.style.color='#fff';} if(status)status.textContent=on?'قسم رمضان مفعّل الآن، ويظهر للعملاء بحسب الجدول المعتمد.':'قسم رمضان غير متاح، والقائمة العادية هي الظاهرة.'; };
    $('v5490-ramadan-toggle')?.addEventListener('click',async()=>{
      if(!isOwner())return;
      const next = root.v37GetRamadanDayOpen?.() !== true;
      const btn=$('v5490-ramadan-toggle');if(btn){btn.disabled=true;btn.textContent='جارٍ الحفظ…';}
      try { const result=await root.v37SetRamadanDayOpen?.(next); if(!result?.synced)throw new Error(result?.error||'لم يؤكد الخادم حفظ وضع رمضان.'); root.renderMenu?.();root.renderHomeItems?.(); paint(); alert(next?'تم تفعيل وضع رمضان ومزامنته.':'تم إيقاف وضع رمضان والعودة للقائمة العادية.'); }
      catch(error){alert('لم يتم تغيير وضع رمضان: '+(error?.message||'تعذر الحفظ السحابي.'));}
      finally{if(btn)btn.disabled=false;paint();}
    });
    paint();
  }

  // ---------------- Images and category coverage ----------------
  const asset = {
    falafel:'assets/menu-v53/falafel-plate-green.jpg', sandwich:'assets/menu-v53/falafel-sandwich-classic.jpg',
    potato:'assets/embedded/48225d8f66a836a4.jpg', egg:'assets/embedded/57704030fc63e38e.jpg',
    chips:'assets/menu-v53/potato-fries.jpg', potatoSlices:'assets/menu-v53/potato-chips.jpg', drink:'assets/menu-v53/tea-glass.jpg',
    sauce:'assets/menu-v53/sauces-set.jpg', ramadan:'assets/ramadan/ramadan-menu-emerald-gold.webp',
    samosa:'assets/menu-v54-9/samosa.webp', salad:'assets/menu-v54-9/salad.webp',
    lemonade:'assets/menu-v54-9/lemonade.webp', fruitJuice:'assets/menu-v54-9/fruit-juice.webp'
  };
  function itemFallback(item) {
    const name=String(item?.name||'').toLowerCase();
    const text=(name+' '+String(item?.description||'')).toLowerCase();
    const cat=String(item?.category||'').toLowerCase();
    const sandwich=/سندوتش|سندويتش|ساندوتش|sandwich/.test(name);
    const plate=/صحن|طبق/.test(name);
    if (/سلطة|سلطه|سلطات/.test(text)||cat==='salads') return asset.salad;
    if (/سمبوس|سامبوس/.test(text)||cat==='samosa') return asset.samosa;
    if (/ليمون|ليمونادة|lemonade/.test(text)) return asset.lemonade;
    if (/عصير فواكه|عصائر|عصر فواكه|فاكهتك|fruit juice/.test(text)) return asset.fruitJuice;
    if (/شاهي|شاي|قلاص|كوب/.test(text)) return asset.drink;
    if (/كيس خبز|روتي|خبز|صامولي|صامولى/.test(name)||cat==='bread') return '';
    if (/شرائح البطاط|بطاطس مدور|بطاط مدور|بطاطس مقلية|رقائق البطاط/.test(text)) return asset.potatoSlices;
    if (/مدهش/.test(text)) return 'assets/embedded/09027aed180d67e0.jpg';
    if (sandwich && /ماكس|max/.test(name)) return 'assets/menu-v53/falafel-sandwich-board.jpg';
    if (sandwich && /فلافل|طعمية/.test(text)) return asset.sandwich;
    if (sandwich && /بيض|egg/.test(text)) return 'assets/menu-v53/falafel-sandwich-egg.jpg';
    if (sandwich && /بطاط|potato/.test(text)) return 'assets/menu-v53/potato-sandwich.jpg';
    if (/بطاط مسلوق|بطاطه مسلوق|بطاطس مسلوق/.test(text)||cat==='potatoes') return asset.potato;
    if (/بيض|egg/.test(text)||cat==='eggs') return asset.egg;
    if (/صحن منوع|منوع|تشكيله|تشكيلة|طبق مشكل/.test(name)) return 'assets/originals/plate-chips-falafel.webp';
    if (plate && /فلافل|طعمية/.test(text)) return 'assets/menu-v53/falafel-plate-green.jpg';
    if (/شيبس|شبس|شيب|fries|chips/.test(name)||cat==='chips') return asset.chips;
    if (/صوص|كاتشب|شطة|سحاوق|إضاف/.test(text)||cat==='additions') return asset.sauce;
    if (/ساندوتش|سندوتش|خبز/.test(text)||cat==='sandwiches') return asset.sandwich;
    if (/رمضان/.test(text)||cat==='ramadan-day') return asset.ramadan;
    if (/طعمية|فلافل/.test(text)||cat==='falafel') return asset.falafel;
    if (/عصير|مشروب|ماء|صحة/.test(text)||cat==='drinks') return asset.fruitJuice;
    return item?.emoji ? '' : asset.falafel;
  }

  root.v5490ImageFallback = itemFallback;
  doc.addEventListener('error', event => {
    const image=event.target;
    if(!image || image.tagName!=='IMG' || image.dataset.v5490FallbackApplied==='1')return;
    const card=image.closest?.('[data-v42-item-id]');
    if(!card)return;
    image.dataset.v5490FallbackApplied='1';
    const id=Number(card.getAttribute('data-v42-item-id'));
    let item=null;try{item=(Array.isArray(appItems)?appItems:[]).find(x=>Number(x.id)===id)||null;}catch(_){}
    const next=itemFallback(item);
    if(next && !String(image.src||'').includes(next)){image.src=next;image.dataset.v5490FallbackApplied='2';return;}
    const emoji=doc.createElement('span');emoji.className='text-5xl';emoji.setAttribute('aria-label',item?.name||'صنف');emoji.textContent=item?.emoji||'🍽️';image.replaceWith(emoji);
  },true);
  function renderHomeRepresentatives() {
    const grid=$('home-items-grid'); if(!grid || typeof appItems==='undefined'||!Array.isArray(appItems))return;
    // Ramadan products belong only to the dedicated Ramadan tab, never home recommendations.
    const active=appItems.filter(x=>x && !x.isUnavailable && String(x.category||'').toLowerCase()!=='ramadan-day');
    const groups=['falafel','sandwiches','salads','potatoes','eggs','chips','drinks','sahawiq','additions'];
    const chosen=[];const used=new Set();
    for(const group of groups){const row=active.find(x=>{let category='';try{category=typeof itemCategory==='function'?itemCategory(x):String(x.category||'');}catch(_){}return category===group||String(x.category||'').toLowerCase()===group;});if(row&&!used.has(String(row.id))){chosen.push(row);used.add(String(row.id));}}
    for(const row of active){if(chosen.length>=10)break;if(!used.has(String(row.id))){chosen.push(row);used.add(String(row.id));}}
    if(typeof root.renderProductCards==='function')grid.innerHTML=root.renderProductCards(chosen.slice(0,10),'home');
  }
  const oldRenderHome=root.renderHomeItems;
  root.renderHomeItems=renderHomeRepresentatives;
  try{renderHomeItems=renderHomeRepresentatives;}catch(_){}
  
  // ---------------- Salad customizer and paid extras grouping ----------------
  const oldConfigure=root.v22ConfigureItem;
  function addSaladChooser() {
    const config=cartApi()?.getCustomization?.();
    const item=config?.item;
    if(!config || !item) return;
    const itemName=String(item.name||'');
    const isVarietySalad=Number(item.id)===617 && /صحن\s*سلطة/.test(itemName);
    if(!isVarietySalad) return;
    const sheet=doc.querySelector('#v22-item-modal .v56-customizer-sheet');
    if(!sheet || $('v5490-salad-customizer')) return;
    const box=doc.createElement('section');
    box.id='v5490-salad-customizer';
    box.style.cssText='margin:12px 0;padding:12px;border:1px solid rgba(212,175,55,.55);border-radius:13px;background:#0d1b1a';
    box.innerHTML='<h4 style="font-weight:900;color:#f6d978;margin-bottom:8px">اختر نوع السلطة</h4><div class="grid grid-cols-2 gap-2"><button type="button" data-salad-kind="متنوع" class="rounded-xl py-2 bg-emerald-700 text-white font-black">متنوع</button><button type="button" data-salad-kind="سلطة" class="rounded-xl py-2 bg-gray-700 text-white font-black">سلطة</button></div><p class="text-[11px] text-amber-100 mt-3">السعر ثابت: 100 ريال. هذا اختيار لنوع السلطة فقط ولا يغيّر السعر.</p>';
    const proposed=$('v55-proposed-price-box');
    if(proposed && sheet.contains(proposed)) proposed.insertAdjacentElement('afterend',box);
    else sheet.appendChild(box);
    config.saladType=config.saladType||'متنوع';
    box.querySelectorAll('[data-salad-kind]').forEach(btn=>{
      btn.style.outline=btn.dataset.saladKind===config.saladType?'2px solid #fbbf24':'none';
      btn.addEventListener('click',()=>{
        config.saladType=btn.dataset.saladKind;
        box.querySelectorAll('[data-salad-kind]').forEach(x=>x.style.outline=x===btn?'2px solid #fbbf24':'none');
      });
    });
  }
  if(typeof oldConfigure==='function'&&!oldConfigure.__v5490Salad) { const wrapped=function(){const result=oldConfigure.apply(this,arguments);setTimeout(addSaladChooser,60);return result;};wrapped.__v5490Salad=true;root.v22ConfigureItem=wrapped;try{v22ConfigureItem=wrapped;}catch(_){} }
  const oldCommit=root.v22CommitItem;
  if(typeof oldCommit==='function'&&!oldCommit.__v5490Salad){const wrapped=function(){const config=cartApi()?.getCustomization?.();const type=config?.saladType||'';const before=getCart().length;const result=oldCommit.apply(this,arguments);const current=getCart();if(current.length>before&&type){try{const raw=typeof cart!=='undefined'&&Array.isArray(cart)?cart:null;const line=raw?.[raw.length-1];if(line)line.saladType=type;cartApi()?.persistCart?.();}catch(_){}}return result;};wrapped.__v5490Salad=true;root.v22CommitItem=wrapped;try{v22CommitItem=wrapped;}catch(_){}}
  const api=cartApi();
  if(api&&typeof api.orderRowsSnapshot==='function'&&!api.orderRowsSnapshot.__v5490Salad){const old=api.orderRowsSnapshot.bind(api);const wrapped=function(){const rows=old();const items=getCart();return rows.map((row,i)=>{const station=Array.isArray(row.station)?row.station:[];if(items[i]?.saladType)station.push('نوع السلطة: '+items[i].saladType);const uniqueStation=[...new Set(station.map(value=>String(value||'').trim()).filter(Boolean))];return {...row,station:uniqueStation,salad_type:items[i]?.saladType||null};});};wrapped.__v5490Salad=true;api.orderRowsSnapshot=wrapped;}
  
  // Paid additions appear under separate subheadings instead of one mixed list.
  const paidRenderer = function(rows) {
    const seen = new Set();
    const clean=(Array.isArray(rows)?rows:[]).filter(a=>a&&a.is_active!==false).filter(a=>{
      const key=String(a.id??a.name??'').trim().toLocaleLowerCase();
      if(!key||seen.has(key))return false;seen.add(key);return true;
    });
    const addonImage=a=>{const n=String(a?.name||'');if(/سلط/.test(n))return asset.salad;if(/بطاط/.test(n))return asset.potato;if(/شيبس|شبس|fries|chips/i.test(n))return asset.chips;if(/سمبوس/.test(n))return asset.samosa;if(/ليمون/.test(n))return asset.lemonade;if(/عصير/.test(n))return asset.fruitJuice;return asset.sauce;};
    const renderRow=a=>`<div class="v22-option v56-addon-option"><span class="flex items-center gap-2 min-w-0"><img src="${addonImage(a)}" alt="${esc(a.name)}" loading="lazy" decoding="async" class="w-10 h-10 rounded-lg object-cover border border-amber-500/30" onerror="this.hidden=true"><span><b>${esc(a.name)}</b><small class="block text-amber-200">${Number(a.price)||0} ريال — ${a.is_bag===true?'في كيس جانبي':'مع الطلب'}</small></span></span><div class="flex items-center gap-2"><button type="button" aria-label="تقليل ${esc(a.name)}" onclick="v22ExtraQty('${esc(a.id)}',-1)" class="bg-gray-800 rounded-lg w-8 h-8 font-black">−</button><b id="v22-extra-${esc(a.id)}">0</b><button type="button" aria-label="زيادة ${esc(a.name)}" onclick="v22ExtraQty('${esc(a.id)}',1)" class="bg-amber-500 text-black rounded-lg w-8 h-8 font-black">+</button></div></div>`;
    return clean.length?`<section class="space-y-1 v5490-paid-addons-single-section"><h5 class="text-amber-200 text-sm font-black border-b border-gray-700 pb-2">إضافات</h5><p class="text-[11px] text-gray-400">إضافات مدفوعة اختيارية — اختر الكمية، وستُضاف مرة واحدة إلى إجمالي الصنف.</p>${clean.map(renderRow).join('')}</section>`:'<p class="text-xs text-gray-400">لا توجد إضافات مدفوعة.</p>';
  };
  // Override the globally visible helper used when item sheets are built.
  root.v5490PaidAddonRowsHtml=paidRenderer;
  try { itemPaidAddonRowsHtml = paidRenderer; } catch (_) {}
  
  // ---------------- Password recovery mode visibility ----------------
  function fixForgotVisibility(mode) {
    const button=doc.querySelector('[data-v41-forgot="1"],button[onclick*="v39ForgotPassword"]'); if(!button)return;
    const current=String(mode || (()=>{try{return authMode;}catch(_){return 'login';}})() || 'login').toLowerCase();
    const registering=['register','signup','sign-up','create'].includes(current);
    button.hidden=registering;button.style.display=registering?'none':'';
  }
  const oldSetAuthMode=root.setAuthMode;
  if(typeof oldSetAuthMode==='function'&&!oldSetAuthMode.__v5490Forgot){const wrapped=function(mode){const result=oldSetAuthMode.apply(this,arguments);fixForgotVisibility(mode);return result;};wrapped.__v5490Forgot=true;root.setAuthMode=wrapped;try{setAuthMode=wrapped;}catch(_){} }
  fixForgotVisibility();
  
  // ---------------- Startup, sidebar, and state refresh ----------------
  function boot() {
    paintOwnerChrome(); ensureExternalActions();
    if(isOwner()){ensureRamadanControl();root.v45RefreshOwnerSidebar?.();root.renderOwnerOrdersPanelV21?.();refreshOwnerBadge().catch(()=>{});}
    renderExternalDraftConfirmation();
    // Native Android has one startup renderer: APP_STARTUP_GATE_V55_11
    // renders the home after consent/local boot, and the safe router renders
    // the menu when opened. Repainting both grids here (and again on window.load)
    // duplicates work during the exact launch window that must remain responsive.
    // Preserve the existing browser/PWA repaint behavior.
    if (!nativeAndroid) {
      try { root.renderMenu?.(); } catch (error) { console.warn('V54.9 menu repaint:',error?.message||error); }
      try { root.renderHomeItems?.(); } catch (error) { console.warn('V54.9 home repaint:',error?.message||error); }
      renderHomeRepresentatives();
    }
    loadExternalOutbox().catch(()=>{});
    if(root.navigator.onLine)loadOwnerQueues(false).catch(()=>{});
    fixForgotVisibility();
  }
  if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
  root.addEventListener('load',boot,{once:true});
  // Keep the owner bell fresh, without full-table polling or visitor-facing indicators.
  root.setInterval(()=>{if(isOwner()){refreshOwnerBadge().catch(()=>{});loadOwnerQueues(false).catch(()=>{});}else paintOwnerChrome();},60000);
  root.addEventListener('storage',event=>{if(event.key==='almutamayiz_orders_v13'||event.key==='alaseel_v5490_external_order_outbox'){if(isOwner()){state.lastLoadAt=0;loadOwnerQueues(true).catch(()=>{});}}});
  doc.addEventListener('visibilitychange',()=>{if(!doc.hidden&&isOwner()){state.lastLoadAt=0;refreshOwnerBadge().catch(()=>{});loadOwnerQueues(false).catch(()=>{});}});
  doc.addEventListener('click',event=>{if(event.target?.closest?.('[data-v5490-external]'))return;});
})(window, document);
