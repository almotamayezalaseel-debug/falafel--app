/* R8.3 — permission-scoped live order state sync.
   Realtime events are only hints; each audience re-reads through its own RLS/RPC path. */
(function installOrderRealtimeSync(root, doc) {
  'use strict';

  const state = root.__ASEEL_ORDER_REALTIME_SYNC__ = {
    version: '1.1.0-priority-events', table: 'public.orders', status: 'waiting-client',
    lastEventAt: 0, lastRefreshAt: 0, lastError: '', eventCount: 0,
    lastRefreshReason: ''
  };
  if (!doc || !doc.createElement) return;

  const client = root.supabaseClientV45 || null;
  if (!client || typeof client.channel !== 'function') {
    state.status = 'client-unavailable';
    return;
  }

  const text = value => String(value == null ? '' : value);
  function orders() {
    try { if (Array.isArray(root.ordersDB)) return root.ordersDB; } catch (_) {}
    try { if (typeof ordersDB !== 'undefined' && Array.isArray(ordersDB)) return ordersDB; } catch (_) {}
    return [];
  }
  function getCurrentUser() {
    try { if (root.currentUser) return root.currentUser; } catch (_) {}
    try { if (typeof currentUser !== 'undefined') return currentUser; } catch (_) {}
    return null;
  }
  function isCloudOwner() {
    try {
      return !!(root.v45IsCloudOwner && root.v45IsCloudOwner() &&
        root.v21OwnerIsVerified && root.v21OwnerIsVerified() &&
        !(root.v45OfflineOwnerMode === true || root.currentUser?.offline === true));
    } catch (_) { return false; }
  }
  function role() { return text(getCurrentUser()?.role).toLowerCase(); }
  async function authUserId() {
    const u=getCurrentUser();
    const known=text(u?.auth_user_id||u?.user_id); if(known) return known;
    try { const r=await client.auth?.getUser?.(); return text(r?.data?.user?.id); } catch (_) { return ''; }
  }
  function findLocalOrder(id) {
    return orders().find(order => String(order.id) === String(id)) || null;
  }
  function statusArabic(row) {
    const raw = text(row && row.status).trim();
    if (raw === 'جديد' && row && row.accepted_at) return 'تم استلام الطلب';
    if (raw === 'جديد' || raw === 'pending' || raw === 'pending_review') return 'قيد الانتظار / المراجعة';
    if (raw === 'قيد التجهيز' || raw === 'جاهز' || raw === 'preparing' || raw === 'ready') return 'قيد التجهيز / التقدم';
    if (raw === 'تم التسليم' || raw === 'delivered') return 'تم التوصيل';
    if (raw === 'ملغي' || raw === 'cancelled') return 'مرفوض / ملغي';
    return raw || 'قيد الانتظار / المراجعة';
  }
  function persistOrders() {
    try {
      const data = orders();
      localStorage.setItem('almutamayiz_orders_v13', JSON.stringify(data));
      localStorage.setItem('alaseel_orders_backup_v31', JSON.stringify(data));
    } catch (error) {
      state.lastError = text(error && error.message || error || 'local-order-cache-failed');
    }
  }
  function renderCustomer() {
    try { if (typeof root.renderUserOrders === 'function') root.renderUserOrders(); } catch (_) {}
    try { if (typeof root.renderOwnerLists === 'function') root.renderOwnerLists(); } catch (_) {}
  }
  function renderOwner() {
    try { if (typeof root.renderOwnerLists === 'function') root.renderOwnerLists(); } catch (_) {}
    try { if (typeof root.renderOwnerOrdersPanelV21 === 'function') root.renderOwnerOrdersPanelV21(); } catch (_) {}
    try { if (typeof root.renderOwnerPanels === 'function' && root.document?.getElementById('tab-owner-dashboard')?.classList.contains('active')) root.renderOwnerPanels(); } catch (_) {}
  }

  async function refreshCustomerOrder(id, reason) {
    if (!navigator.onLine || !client.from) return false;
    const local = findLocalOrder(id);
    if (!local) return false;
    try {
      // RLS limits this read to the signed-in customer's own order (or another
      // explicitly permitted audience). No service key or broad REST endpoint is used.
      const result = await client.from('orders')
        .select('id,user_id,status,accepted_at,priority,fulfillment_type,delivery_fee,subtotal,total,order_code,order_number,updated_at')
        .eq('id', String(id)).maybeSingle();
      if (result.error) throw result.error;
      const row = result.data;
      if (!row || String(row.id) !== String(local.id)) return false;
      local.status = row.status || local.status;
      local.statusArabic = statusArabic(row);
      local.status_ar = local.statusArabic;
      local.acceptedAt = row.accepted_at || null;
      local.accepted_at = row.accepted_at || null;
      if (row.priority) local.priority = row.priority;
      if (row.fulfillment_type) {
        local.fulfillmentType = row.fulfillment_type;
        local.fulfillment_type = row.fulfillment_type;
      }
      if (row.delivery_fee !== null && row.delivery_fee !== undefined) {
        local.deliveryFee = Number(row.delivery_fee) || 0;
        local.delivery_fee = Number(row.delivery_fee) || 0;
      }
      if (row.subtotal !== null && row.subtotal !== undefined) local.subtotal = Number(row.subtotal) || 0;
      if (row.total !== null && row.total !== undefined) local.total = Number(row.total) || 0;
      if (row.order_code || row.order_number) local.orderNum = String(row.order_code || row.order_number);
      local.fromCloud = true;
      local.syncState = 'synced';
      local.lastCloudStatusAt = row.updated_at || new Date().toISOString();
      persistOrders();
      renderCustomer();
      state.lastError = '';
      state.lastRefreshReason = reason || 'customer-order-readback';
      state.lastRefreshAt = Date.now();
      return true;
    } catch (error) {
      state.lastError = text(error && error.message || error || 'customer-order-refresh-failed');
      return false;
    }
  }

  function notifyOwner(title, body) {
    try {
      let el = doc.getElementById('aseel-owner-live-toast');
      if (!el) { el = doc.createElement('div'); el.id='aseel-owner-live-toast'; el.dir='rtl'; el.style.cssText='position:fixed;z-index:70000;top:12px;left:12px;right:12px;max-width:520px;margin:auto;padding:12px 14px;border-radius:14px;background:#10243a;color:#fff;border:1px solid #d4af37;box-shadow:0 10px 30px #0008;font-size:13px;line-height:1.8'; doc.body.appendChild(el); }
      el.textContent = text(title) + ' — ' + text(body); el.style.display='block'; clearTimeout(el._hide); el._hide=setTimeout(()=>{el.style.display='none';},8500);
      if (doc.visibilityState==='hidden' && 'Notification' in root && root.Notification.permission==='granted') new root.Notification(text(title),{body:text(body),tag:'aseel-'+text(title)});
    } catch (_) {}
  }
  async function refreshOwnerOrder(id, reason) {
    if (!navigator.onLine || !isCloudOwner() || !id || !client.from) return false;
    try {
      const result = await client.from('orders').select('id,order_number,branch_id,customer_id,customer_name,customer_phone,delivery_address,customer_note,status,subtotal,delivery_fee,discount_amount,total,created_at,updated_at').eq('id',String(id)).maybeSingle();
      if (result.error) throw result.error;
      const row=result.data; if(!row) return false;
      const items=await client.from('order_items').select('order_id,item_name,quantity,unit_price,line_total').eq('order_id',String(id));
      if(items.error) throw items.error;
      const lines=Array.isArray(items.data)?items.data:[];
      const local={id:row.id,orderNum:row.order_number,branchId:row.branch_id,branchName:(root.v21RemoteBranches||[]).find(b=>String(b.id)===String(row.branch_id))?.name||'غير محدد',customerName:row.customer_name,userPhone:row.customer_phone,address:row.delivery_address,customerNote:row.customer_note,itemsSummary:lines.map(i=>text(i.item_name)+' × '+text(i.quantity)).join('، '),total:Number(row.total)||0,subtotal:Number(row.subtotal)||0,deliveryFee:Number(row.delivery_fee)||0,discountAmount:Number(row.discount_amount)||0,status:row.status,isRegisteredUser:!!row.customer_id,pointsApproved:false,createdAt:row.created_at,updatedAt:row.updated_at,syncState:'synced',fromCloud:true};
      const list=orders(),index=list.findIndex(x=>String(x.id)===String(row.id));
      if(index>=0)Object.assign(list[index],local);else{list.push(local);notifyOwner('طلب جديد وصل إلى الإدارة','طلب رقم '+text(row.order_number||row.id)+' من '+text(row.customer_name||'عميل')+' — '+(Number(row.total)||0)+' ريال');}
      persistOrders();renderOwner();state.lastError='';state.lastRefreshReason=reason||'owner-order-single-row';state.lastRefreshAt=Date.now();return true;
    } catch(error){state.lastError=text(error&&error.message||error||'owner-order-single-row-failed');return false;}
  }

  async function refreshOwner(reason) {
    if (!navigator.onLine || !isCloudOwner() || typeof root.v22LoadOwnerOrders !== 'function') return false;
    try {
      await root.v22LoadOwnerOrders();
      renderOwner();
      state.lastError = '';
      state.lastRefreshReason = reason || 'owner-order-rpc-readback';
      state.lastRefreshAt = Date.now();
      return true;
    } catch (error) {
      state.lastError = text(error && error.message || error || 'owner-order-refresh-failed');
      return false;
    }
  }

  let refreshTimer = null;
  const refreshQueue = new Set();
  function scheduleRefresh(row, eventType, reason) {
    const id = row && row.id != null ? String(row.id) : '';
    if (id) refreshQueue.add(id);
    if (refreshTimer) clearTimeout(refreshTimer);
    refreshTimer = setTimeout(async () => {
      refreshTimer = null;
      const ids = [...refreshQueue];
      refreshQueue.clear();
      if (isCloudOwner()) {
        for (const orderId of ids) await refreshOwnerOrder(orderId, reason || 'owner-realtime-' + eventType.toLowerCase());
        return;
      }
      if (role() === 'customer') {
        for (const orderId of ids) await refreshCustomerOrder(orderId, reason || 'customer-realtime');
        return;
      }
      if (role() === 'worker' && typeof root.v53LoadWorkerOrders === 'function') {
        try { await root.v53LoadWorkerOrders(); state.lastRefreshAt = Date.now(); state.lastError = ''; }
        catch (error) { state.lastError = text(error && error.message || error); }
      }
    }, 280);
  }

  function handleChange(payload) {
    state.lastEventAt = Date.now();
    state.eventCount += 1;
    const type = text(payload && payload.eventType).toUpperCase();
    const row = type === 'DELETE' ? payload && payload.old : payload && payload.new;
    if (!row || row.id == null) return;
    // Deletion is not expected in the customer order lifecycle. The owner list
    // is reconciled through its guarded RPC; other audiences never infer deletion.
    if (type === 'DELETE' && !isCloudOwner()) return;
    scheduleRefresh(row, type, 'orders-' + type.toLowerCase());
  }

  async function reconcile(reason) {
    if (!navigator.onLine) return false;
    if (isCloudOwner()) return false; // Owner orders are event-driven; full reads only on explicit Orders refresh.
    if (role() === 'customer') {
      const visible = orders().filter(order => order && (order.fromCloud || order.syncState === 'synced'));
      let changed = false;
      for (const order of visible.slice(0, 8)) changed = (await refreshCustomerOrder(order.id, reason || 'customer-reconnect')) || changed;
      return changed;
    }
    if (role() === 'worker' && typeof root.v53LoadWorkerOrders === 'function') {
      try { await root.v53LoadWorkerOrders(); state.lastRefreshAt = Date.now(); return true; } catch (_) { return false; }
    }
    return false;
  }

  let badgeCounts={orders:0,redemptions:0,messages:0};
  function updateActivityBadges(extra = {}) {
    if (!isCloudOwner() && role() !== 'worker') return;
    let host = doc.getElementById('aseel-live-activity-badges');
    if (!host) {
      host = doc.createElement('div'); host.id = 'aseel-live-activity-badges'; host.dir = 'rtl';
      host.style.cssText = 'position:fixed;z-index:65000;bottom:calc(env(safe-area-inset-bottom,0px) + 12px);right:10px;display:flex;gap:6px;flex-wrap:wrap;max-width:calc(100vw - 20px);pointer-events:none;font:900 11px system-ui';
      doc.body.appendChild(host);
    }
    const pending = Number.isFinite(Number(extra.orders)) ? Number(extra.orders) : orders().filter(o => ['جديد','قيد الانتظار','pending','pending_review','قيد المراجعة'].includes(text(o.status || o.statusArabic))).length;
    const redemptions = Number.isFinite(Number(extra.redemptions)) ? Number(extra.redemptions) : badgeCounts.redemptions;
    const messages = Number.isFinite(Number(extra.messages)) ? Number(extra.messages) : (Number(host.dataset.messages || 0) + Number(extra.messagesDelta || 0));
    badgeCounts={...badgeCounts,orders:pending,redemptions,messages};
    host.dataset.messages = String(messages);
    const chips = isCloudOwner() ? [['طلبات',pending],['طلبات نقاط',redemptions],['رسائل',messages]] : [['طلبات الفرع',pending],['مكافآت',redemptions],['رسائل',messages]];
    host.innerHTML = chips.map(([label,n])=>'<span style="background:#111827eF;color:#fff;border:1px solid #c9a64d;border-radius:999px;padding:6px 9px">'+label+' <b>'+Number(n||0)+'</b></span>').join('');
  }
  updateActivityBadges();
  let badgeRefreshTimer=null, badgeRefreshFlight=null;
  async function refreshUrgentBadges(reason='urgent-event') {
    if(!navigator.onLine||!client.from||badgeRefreshFlight)return badgeRefreshFlight||false;
    badgeRefreshFlight=(async()=>{
      const jobs=[];
      if(isCloudOwner()){
        jobs.push(client.from('orders').select('id',{count:'exact',head:true}).in('status',['جديد','pending','pending_review','قيد الانتظار']));
        jobs.push(client.from('points_redemptions').select('id',{count:'exact',head:true}).in('status',['requested','pending','approved']));
        jobs.push(client.from('notifications').select('id',{count:'exact',head:true}).is('read_at',null));
      } else if(role()==='worker') {
        const uid=await authUserId();
        if(uid){
          const w=await client.from('workers').select('id,branch_id,active').eq('auth_user_id',uid).maybeSingle();
          if(w.error)throw w.error;
          if(w.data?.active){
            jobs.push(client.from('orders').select('id',{count:'exact',head:true}).eq('branch_id',w.data.branch_id).in('status',['جديد','قيد التجهيز','جاهز']));
            jobs.push(client.from('points_redemptions').select('id',{count:'exact',head:true}).eq('target_branch_id',w.data.branch_id).in('status',['approved']));
            jobs.push(client.from('notifications').select('id',{count:'exact',head:true}).eq('user_id',uid).is('read_at',null));
          }
        }
      }
      if(!jobs.length)return false;
      const results=await Promise.all(jobs);
      results.forEach(r=>{if(r.error)throw r.error;});
      const next={};
      if(isCloudOwner()){next.orders=Number(results[0].count||0);next.redemptions=Number(results[1].count||0);next.messages=Number(results[2].count||0);}
      else {next.orders=Number(results[0]?.count||0);next.redemptions=Number(results[1]?.count||0);next.messages=Number(results[2]?.count||0);}
      updateActivityBadges(next);state.lastBadgeRefreshAt=Date.now();state.lastBadgeRefreshReason=reason;return true;
    })().catch(e=>{state.lastError=text(e?.message||e||'urgent_badge_refresh_failed');return false;}).finally(()=>{badgeRefreshFlight=null;});
    return badgeRefreshFlight;
  }
  function scheduleUrgentBadges(reason){if(badgeRefreshTimer)root.clearTimeout(badgeRefreshTimer);badgeRefreshTimer=root.setTimeout(()=>{badgeRefreshTimer=null;refreshUrgentBadges(reason);},180);}

  try {
    const channel = client.channel('aseel-orders-live-sync-r84');
    channel.on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, handleChange)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'points_redemptions' }, async payload => {
        state.lastEventAt = Date.now();
        const row=payload?.new||payload?.old||{};
        if (isCloudOwner()) {
          if (String(payload?.eventType || '').toUpperCase() === 'INSERT') notifyOwner('طلب نقاط جديد','تم تسجيل طلب استبدال نقاط جديد.');
          try { await root.v24RefreshOwnerSection?.('points_redemptions'); } catch (error) { state.lastError = text(error?.message || error); }
          scheduleUrgentBadges('points-redemption-'+String(payload?.eventType||'change').toLowerCase());
        } else if(role()==='worker') {
          // Worker RLS exposes only approved redemptions assigned to their branch/identity.
          try { await root.v52LoadWorkerRedemptions?.(); } catch(error) { state.lastError=text(error?.message||error); }
          scheduleUrgentBadges('worker-redemption-change');
          if(String(payload?.eventType||'').toUpperCase()==='INSERT')notifyOwner('مكافأة جديدة للفرع','وصل طلب مكافأة معتمد أو تحديث جديد.');
        } else if(role()==='customer') {
          try { await root.v52LoadMyRedemptions?.(); } catch(error) { state.lastError=text(error?.message||error); }
          try { await root.v52RefreshCustomerPoints?.(); } catch(error) { state.lastError=text(error?.message||error); }
        }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'points_ledger' }, async payload => {
        state.lastEventAt=Date.now();
        if(role()==='customer'){
          try{await root.v52RefreshCustomerPoints?.();}catch(error){state.lastError=text(error?.message||error);}
          if(String(payload?.eventType||'').toUpperCase()==='INSERT')notifyOwner('تم تحديث نقاطك','أضيفت حركة جديدة إلى سجل نقاطك.');
        } else if(isCloudOwner()) {
          if(String(payload?.eventType||'').toUpperCase()==='INSERT')notifyOwner('حركة نقاط جديدة','تم تسجيل حركة في سجل النقاط.');
          scheduleUrgentBadges('points-ledger-change');
        }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'customers' }, async payload => {
        state.lastEventAt=Date.now();
        const row=payload?.new||payload?.old||{};
        if(role()==='customer'){
          const uid=await authUserId();
          if(uid&&text(row.auth_user_id)===uid){try{await root.v52RefreshCustomerPoints?.();}catch(error){state.lastError=text(error?.message||error);}}
        } else if(isCloudOwner()) scheduleUrgentBadges('customer-record-change');
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications' }, async payload => {
        const row = payload?.new; if (!row) return;
        let userId = text(getCurrentUser()?.auth_user_id || getCurrentUser()?.user_id || getCurrentUser()?.id);
        if (!userId && client.auth?.getUser) { try { const auth = await client.auth.getUser(); userId = text(auth?.data?.user?.id); } catch (_) {} }
        if (isCloudOwner() || (userId && text(row.user_id) === userId)) {
          notifyOwner(row.title || 'إشعار جديد', row.body || 'لديك تحديث جديد.');
          const badge = doc.getElementById('notif-badge');
          if (badge) { badge.textContent = String((Number(badge.textContent)||0)+1); badge.style.display = 'inline-flex'; }
          updateActivityBadges({messagesDelta:1});
          scheduleUrgentBadges('notification-insert');
        }
      })
      .subscribe(status => {
        state.status = text(status || 'unknown').toLowerCase();
        if (state.status === 'channel_error' || state.status === 'timed_out') {
          state.lastError = state.status;
          root.AseelOperationFeedback?.error(state.status === 'timed_out' ? 'انتهت مهلة الاتصال الفوري. سيحاول التطبيق إعادة الاتصال دون إعادة تحميل البيانات.' : 'تعذر الاتصال الفوري بالطلبات والإشعارات. تحقق من الإنترنت.');
        } else if (state.status === 'subscribed') {
          state.lastError = '';
          if(isCloudOwner()||role()==='worker')scheduleUrgentBadges('realtime-subscribed');
          if(role()==='customer')reconcile('realtime-subscribed').catch(()=>{});
        }
      });
    state.channel = channel;
  } catch (error) {
    state.status = 'subscribe-error';
    state.lastError = text(error && error.message || error || 'orders-realtime-subscribe-failed');
  }

  if (root.addEventListener) root.addEventListener('online', () => { if (role() === 'customer' || role() === 'worker') reconcile('online-priority-only').catch(() => {}); });
  if (doc.addEventListener) doc.addEventListener('visibilitychange', () => {
    if (doc.visibilityState === 'visible') updateActivityBadges();
  });

  state.handleChange = handleChange;
  state.refreshUrgentBadges=refreshUrgentBadges;
  state.scheduleUrgentBadges=scheduleUrgentBadges;
  state.updateActivityBadges = updateActivityBadges;
  state.refreshCustomerOrder = refreshCustomerOrder;
  state.refreshOwner = refreshOwner;
  state.refreshOwnerOrder = refreshOwnerOrder;
  state.reconcile = reconcile;
  state.status = state.status === 'waiting-client' ? 'listening' : state.status;
  if(isCloudOwner()||role()==='worker')scheduleUrgentBadges('session-ready');
  root.aseelOrderRealtimeSyncReady = true;
})(typeof window !== 'undefined' ? window : globalThis, typeof document !== 'undefined' ? document : null);
