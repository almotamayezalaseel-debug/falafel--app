/* Release 55.0.0 — safe edit-and-resubmit for a cancelled delivery order, retained from P5.1.
 * Keeps the cancelled row immutable and creates a new pending order with the edited customer-proposed fee.
 */
(function installCancelledDeliveryEdit(root, doc) {
  'use strict';
  if (!root || !doc || root.__ASEEL_CANCELLED_ORDER_EDIT_V1__) return;
  const state = root.__ASEEL_CANCELLED_ORDER_EDIT_V1__ = { version: '1.0.1-p4.3', installed: true, lastError: '' };
  const $ = id => doc.getElementById(id);
  const clean = value => String(value ?? '').trim().toLowerCase();
  const rows = () => Array.isArray(root.ordersDB) ? root.ordersDB : [];
  const isOwner = () => clean(root.currentUser?.role) === 'owner';
  const cancelled = order => ['cancelled', 'canceled', 'ملغي', 'ملغى', 'مرفوض', 'مرفوض / ملغي'].includes(clean(order?.status));
  const delivery = order => clean(order?.fulfillmentType || order?.fulfillment_type || 'delivery') === 'delivery';
  const idFromCard = card => String(card?.getAttribute('data-order-id') || '');
  const findOrder = card => {
    const id = idFromCard(card);
    return rows().find(order => String(order.id).replace(/[^a-zA-Z0-9_-]/g, '') === id) || null;
  };
  function getFee(order) {
    return Number(order?.customerDeliveryFee ?? order?.customer_delivery_fee ?? order?.deliveryFee ?? order?.delivery_fee ?? 0) || 0;
  }
  function showEditor(order, button) {
    const previous = getFee(order);
    const raw = root.prompt('رسوم التوصيل المقترحة الجديدة بالريال. اكتب 0 إذا كان التوصيل مجانياً:', String(previous));
    if (raw === null) return;
    const value = String(raw).trim();
    if (!/^\d{1,6}$/.test(value) || !Number.isSafeInteger(Number(value)) || Number(value) < 0 || Number(value) > 100000) {
      root.alert('أدخل مبلغاً صحيحاً من 0 إلى 100000 ريال.');
      return;
    }
    const fee = Number(value);
    if (!root.confirm('سيُنشأ طلب جديد بالرسوم المقترحة (' + fee + ' ريال)، وسيبقى الطلب السابق محفوظاً بحالة ملغي. هل تريد المتابعة؟')) return;
    if (typeof root.v41ResubmitCancelledDeliveryOrder !== 'function') {
      root.alert('ميزة إعادة إرسال الطلب المعدّل غير جاهزة في هذا الإصدار. لم يتم تغيير الطلب السابق.');
      return;
    }
    button.disabled = true;
    button.textContent = 'جارٍ حفظ الطلب المعدّل…';
    Promise.resolve(root.v41ResubmitCancelledDeliveryOrder(order.id, fee)).then(copy => {
      const msg = copy?.syncState === 'synced'
        ? 'تم إرسال الطلب المعدّل إلى الإدارة. الطلب السابق ما زال محفوظاً كملغي.'
        : 'تم حفظ الطلب المعدّل على الجهاز، وسيُرسل إلى الإدارة عند توفر الاتصال. الطلب السابق ما زال محفوظاً كملغي.';
      root.alert(msg);
      root.renderUserOrders?.();
    }).catch(error => {
      state.lastError = String(error?.message || error || 'resubmit_failed');
      root.alert(state.lastError);
      button.disabled = false;
      button.textContent = 'تعديل المبلغ وإعادة إرسال الطلب';
    });
  }
  function bindCard(card) {
    if (!card || isOwner() || !card.matches('[data-order-card="customer"]')) return;
    const order = findOrder(card);
    if (!order || !cancelled(order) || !delivery(order)) return;
    let button = card.querySelector('[data-v41-edit-cancelled-fee]');
    if (!button) {
      // Reuse the legacy resubmit button so customers never see two competing actions.
      button = [...card.querySelectorAll('button')].find(node => /إعادة إرسال الطلب/.test(node.textContent || '')) || null;
      if (!button) {
        button = doc.createElement('button');
        card.appendChild(button);
      }
      button.type = 'button';
      button.dataset.v41EditCancelledFee = '1';
      button.className = 'w-full bg-amber-500 text-black px-3 py-2.5 rounded-lg text-xs font-black mt-2';
      button.textContent = 'تعديل المبلغ وإعادة إرسال الطلب';
    }
    if (button.dataset.v41EditBound === '1') return;
    button.dataset.v41EditBound = '1';
    button.onclick = () => showEditor(order, button);
    let note = card.querySelector('[data-v41-cancelled-edit-note]');
    if (!note) {
      note = doc.createElement('p');
      note.dataset.v41CancelledEditNote = '1';
      note.className = 'text-[10px] leading-6 text-amber-200';
      note.textContent = 'يمكنك تعديل رسوم التوصيل وإعادة إرسال الطلب. سيبقى الطلب السابق محفوظاً في السجل بحالة ملغي.';
      button.insertAdjacentElement('beforebegin', note);
    }
  }
  function scan() {
    const host = $('user-orders-list');
    if (!host) return;
    host.querySelectorAll('[data-order-card="customer"]').forEach(bindCard);
  }
  function boot() {
    scan();
    const host = $('user-orders-list') || doc.body;
    if (root.MutationObserver && !state.observer) {
      state.observer = new root.MutationObserver(scan);
      state.observer.observe(host, { childList: true, subtree: true });
    }
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();
  if (typeof root.renderUserOrders === 'function' && !root.renderUserOrders.__v41CancelledEditWrapped) {
    const original = root.renderUserOrders;
    const wrapped = function () { const result = original.apply(this, arguments); scan(); return result; };
    wrapped.__v41CancelledEditWrapped = true;
    root.renderUserOrders = wrapped;
    try { renderUserOrders = wrapped; } catch (_) {}
  }
  state.scan = scan;
})(typeof window !== 'undefined' ? window : globalThis, typeof document !== 'undefined' ? document : null);
