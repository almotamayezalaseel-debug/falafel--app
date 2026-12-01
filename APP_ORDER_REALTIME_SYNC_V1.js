/* R8.3 — permission-scoped live order state sync.
   Realtime events are only hints; each audience re-reads through its own RLS/RPC path. */
(function installOrderRealtimeSync(root, doc) {
  'use strict';

  const state = root.__ASEEL_ORDER_REALTIME_SYNC__ = {
    version: '1.0.0', table: 'public.orders', status: 'waiting-client',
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
        // The owner RPC also discovers newly inserted orders and returns the
        // server-computed Arabic status label and workflow metadata.
        await refreshOwner(reason || 'owner-realtime-' + eventType.toLowerCase());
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
    if (isCloudOwner()) return refreshOwner(reason || 'owner-reconnect');
    if (role() === 'customer') {
      const visible = orders().filter(order => order && (order.fromCloud || order.syncState === 'synced'));
      let changed = false;
      for (const order of visible.slice(0, 40)) changed = (await refreshCustomerOrder(order.id, reason || 'customer-reconnect')) || changed;
      return changed;
    }
    if (role() === 'worker' && typeof root.v53LoadWorkerOrders === 'function') {
      try { await root.v53LoadWorkerOrders(); state.lastRefreshAt = Date.now(); return true; } catch (_) { return false; }
    }
    return false;
  }

  try {
    const channel = client.channel('aseel-orders-live-sync-r83');
    channel.on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, handleChange)
      .subscribe(status => {
        state.status = text(status || 'unknown').toLowerCase();
        if (state.status === 'channel_error' || state.status === 'timed_out') state.lastError = state.status;
        else if (state.status === 'subscribed') state.lastError = '';
      });
    state.channel = channel;
  } catch (error) {
    state.status = 'subscribe-error';
    state.lastError = text(error && error.message || error || 'orders-realtime-subscribe-failed');
  }

  if (root.addEventListener) root.addEventListener('online', () => { reconcile('online').catch(() => {}); });
  if (doc.addEventListener) doc.addEventListener('visibilitychange', () => {
    if (doc.visibilityState === 'visible' && Date.now() - Number(state.lastRefreshAt || 0) > 60000) {
      reconcile('foreground-reconcile').catch(() => {});
    }
  });

  state.handleChange = handleChange;
  state.refreshCustomerOrder = refreshCustomerOrder;
  state.refreshOwner = refreshOwner;
  state.reconcile = reconcile;
  state.status = state.status === 'waiting-client' ? 'listening' : state.status;
  root.aseelOrderRealtimeSyncReady = true;
})(typeof window !== 'undefined' ? window : globalThis, typeof document !== 'undefined' ? document : null);
