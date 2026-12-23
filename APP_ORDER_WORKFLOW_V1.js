/* 55.7.0 — customer checkout workflow, agreed delivery fee input, and brand share styling. */
(function installAseelOrderWorkflow(root, doc) {
  'use strict';
  if (!root || !doc || root.__ASEEL_ORDER_WORKFLOW__) return;
  const state = root.__ASEEL_ORDER_WORKFLOW__ = { version: '1.7.8-v55.7-final-order-workflow', installed: true, status: 'initializing' };
  const $ = id => doc.getElementById(id);
  const allowedFulfillment = new Set(['delivery', 'local', 'takeaway']);
  const allowedPriority = new Set(['normal', 'fast', 'urgent']);
  const prefsKey = 'alaseel_order_checkout_preferences_v1';

  function loadPrefs() {
    try { const value = JSON.parse(root.localStorage.getItem(prefsKey) || '{}'); return value && typeof value === 'object' ? value : {}; }
    catch (_) { return {}; }
  }
  function savePrefs() {
    try { root.localStorage.setItem(prefsKey, JSON.stringify({
      fulfillment: $('r7-order-fulfillment')?.value || 'delivery',
      priority: $('r7-order-priority')?.value || 'normal'
    })); } catch (_) {}
  }
  function feeValue() {
    const mode = $('r7-order-fulfillment')?.value || 'delivery';
    if (mode !== 'delivery') return 0;
    const raw = String($('r7-order-delivery-fee')?.value ?? '').trim();
    if (!/^\d{1,6}$/.test(raw)) return 0;
    const value = Number(raw);
    return Number.isSafeInteger(value) && value >= 0 && value <= 100000 ? value : 0;
  }
  function installBrandStyles() {
    if ($('r8-ux-brand-channel-style')) return;
    const style = doc.createElement('style');
    style.id = 'r8-ux-brand-channel-style';
    style.textContent = `
      #v41-order-actions .v41-platform-grid button[data-channel]{display:flex!important;align-items:center!important;justify-content:center!important;gap:8px!important;min-height:46px!important;border-radius:12px!important;border:1px solid transparent!important;color:#fff!important;font-weight:900!important;box-shadow:0 4px 12px #0004!important}
      #v41-order-actions .v41-platform-grid button[data-channel] i{font-size:18px!important;line-height:1!important}
      #v41-order-actions .v41-platform-grid button[data-channel="whatsapp"]{background:#25D366!important;border-color:#25D366!important;color:#082b16!important}
      #v41-order-actions .v41-platform-grid button[data-channel="messenger"]{background:#0866FF!important;border-color:#0866FF!important}
      #v41-order-actions .v41-platform-grid button[data-channel="facebook"]{background:#1877F2!important;border-color:#1877F2!important}
      #v41-order-actions .v41-platform-grid button[data-channel="instagram"]{background:linear-gradient(110deg,#833AB4,#E1306C,#FCAF45)!important;border-color:#c13584!important}
      #v41-order-actions .v41-platform-grid button[data-channel="telegram"]{background:#229ED9!important;border-color:#229ED9!important}
      #v41-order-actions .v41-platform-grid button[data-channel="x"]{background:#000!important;border-color:#555!important}
      #v41-order-actions .v41-platform-grid button[data-channel="tiktok"]{background:#000!important;border-color:#25F4EE!important;box-shadow:3px 0 0 #FE2C55!important}
      #v41-order-actions .v41-platform-grid button[data-channel="share"]{background:#475569!important;border-color:#94a3b8!important}
      #v41-order-actions .v41-platform-grid button[data-channel="copy"]{background:#475569!important;border-color:#94a3b8!important}
      #v41-order-actions .v41-platform-grid button[data-channel="call"]{background:#c79b22!important;border-color:#e8c75a!important;color:#211600!important}
      #v41-order-actions .v41-platform-grid button[data-channel="sms"]{background:#64748b!important;border-color:#94a3b8!important}
      #tab-cart #r7-delivery-fee-wrap{padding:10px;border:1px solid rgba(212,175,55,.45);border-radius:12px;background:rgba(212,175,55,.07)}
      #tab-cart #r7-delivery-fee-wrap[hidden]{display:none!important}
      #tab-cart #r7-order-delivery-fee{display:block;width:100%;min-height:58px;margin-top:8px;padding:14px 15px;border-radius:12px;background:#050b15;color:#fff;border:2px solid #d4af37;font-size:20px;font-weight:1000;text-align:center;box-sizing:border-box;letter-spacing:.4px}
      #tab-cart #r7-delivery-fee-warning{font-size:12px;line-height:2;color:#fff1bf;margin:9px 0 0;padding:9px 10px;border-radius:9px;background:rgba(146,64,14,.22);border-right:3px solid #f59e0b}
      #tab-cart #r7-order-priority{position:absolute!important;left:-10000px!important;width:1px!important;height:1px!important;opacity:0!important;pointer-events:none!important}
      #tab-cart #r7-order-priority-buttons{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-top:7px}
      #tab-cart #r7-order-priority-buttons button{min-height:44px;border:2px solid transparent;border-radius:11px;padding:9px 6px;color:#fff;font-weight:900;font-size:13px;transition:transform .12s,box-shadow .12s,opacity .12s}
      #tab-cart #r7-order-priority-buttons button[aria-pressed="true"]{border-color:#fff;box-shadow:0 0 0 2px rgba(212,175,55,.7),0 5px 14px #0008;transform:translateY(-1px)}
      #tab-cart #r7-order-priority-buttons button[data-priority="urgent"]{background:#EF4444}
      #tab-cart #r7-order-priority-buttons button[data-priority="fast"]{background:#F97316;color:#241000}
      #tab-cart #r7-order-priority-buttons button[data-priority="normal"]{background:#9CA3AF;color:#111827}
      #v41-order-actions .v41-platform-hint{font-size:10px;color:#cbd5e1;line-height:1.8}
            #tab-cart .v41-addons-heading{display:flex;align-items:center;gap:9px;margin-bottom:8px}
      #tab-cart .v41-addons-heading img{width:48px;height:44px;object-fit:cover;border-radius:8px;border:1px solid rgba(212,175,55,.6);flex:0 0 auto}
      #tab-cart .v41-addons-heading h4{margin:0}
    `;
    (doc.head || doc.documentElement).appendChild(style);
  }
  function wrapCartTotal() {
    if (typeof root.updateCartDisplay !== 'function' || root.updateCartDisplay.__r8FeeWrapped) return;
    const original = root.updateCartDisplay;
    const wrapped = function () {
      const out = original.apply(this, arguments);
      const total = $('cart-total-price');
      if (total) {
        const base = Number(String(total.textContent || '').replace(/[^0-9.]/g, '')) || 0;
        let paid = 0;
        try {
          const selected = typeof root.v41GetSelectedPaidRows === 'function' ? root.v41GetSelectedPaidRows() : [];
          paid = (Array.isArray(selected) ? selected : []).reduce((sum, row) => sum + (Number(row?.line_total) || 0), 0);
        } catch (_) { paid = 0; }
        const cartButtons = $('cart-items-list')?.querySelectorAll('button[onclick*="changeCartQty"]')?.length || 0;
        const hasItems = cartButtons > 0;
        const mode = $('r7-order-fulfillment')?.value || 'delivery';
        const isDelivery = mode === 'delivery';
        const rawFee = String($('r7-order-delivery-fee')?.value ?? '').trim();
        const feeIsValid = !isDelivery || (/^\d{1,6}$/.test(rawFee) && Number.isSafeInteger(Number(rawFee)) && Number(rawFee) >= 0 && Number(rawFee) <= 100000);
        const fee = isDelivery ? feeValue() : 0;
        const itemAndAddonTotal = base + (hasItems ? paid : 0);
        const feeTotal = hasItems && isDelivery && feeIsValid ? fee : 0;
        const finalTotal = itemAndAddonTotal + feeTotal;
        total.textContent = !hasItems ? '0 ريال' : (!feeIsValid ? itemAndAddonTotal.toLocaleString('en-US') + ' ريال + رسوم التوصيل' : finalTotal.toLocaleString('en-US') + ' ريال');
        let breakdown = $('r7-live-order-total-preview');
        if (!breakdown && total.parentElement) {
          breakdown = doc.createElement('div'); breakdown.id = 'r7-live-order-total-preview';
          breakdown.dir = 'rtl'; breakdown.style.cssText = 'display:grid;gap:5px;margin:9px 0 12px;padding:10px 12px;border:1px solid rgba(212,175,55,.35);border-radius:11px;background:#101827;font-size:11px;color:#e2e8f0';
          total.parentElement.insertAdjacentElement('afterend', breakdown);
        }
        if (breakdown) {
          breakdown.hidden = !hasItems;
          const feeLabel = !isDelivery ? 'لا توجد — استلام محلي أو سفري' : feeIsValid ? fee.toLocaleString('en-US') + ' ريال' : 'أدخل المبلغ المقترح أعلاه';
          const totalLabel = !isDelivery || feeIsValid ? 'الإجمالي التقديري حسب المبلغ المقترح' : 'الإجمالي قبل إدخال رسوم التوصيل';
          breakdown.innerHTML = '<div style="display:flex;justify-content:space-between;gap:8px"><span>الأصناف والإضافات المجانية</span><b>'+base.toLocaleString('en-US')+' ريال</b></div>' +
            '<div style="display:flex;justify-content:space-between;gap:8px"><span>الإضافات المدفوعة</span><b>'+((hasItems?paid:0).toLocaleString('en-US'))+' ريال</b></div>' +
            '<div style="display:flex;justify-content:space-between;gap:8px"><span>رسوم التوصيل</span><b>'+feeLabel+'</b></div>' +
            '<div style="display:flex;justify-content:space-between;gap:8px;border-top:1px solid #475569;padding-top:6px;color:#f5d76e;font-weight:900"><span>'+totalLabel+'</span><b>'+finalTotal.toLocaleString('en-US')+' ريال</b></div>';
        }
      }
      return out;
    };
    wrapped.__r8FeeWrapped = true;
    root.updateCartDisplay = wrapped;
    try { updateCartDisplay = wrapped; } catch (_) {}
  }
  function paintPriorityButtons() {
    const select = $('r7-order-priority');
    const wrap = $('r7-order-priority-buttons');
    if (!select || !wrap) return;
    const value = allowedPriority.has(select.value) ? select.value : 'normal';
    wrap.querySelectorAll('button[data-priority]').forEach(button => {
      const selected = button.getAttribute('data-priority') === value;
      button.setAttribute('aria-pressed', String(selected));
      button.style.opacity = selected ? '1' : '.78';
    });
  }
  function setPriority(value) {
    if (!allowedPriority.has(value)) return false;
    const select = $('r7-order-priority');
    if (!select) return false;
    select.value = value;
    state.priority = value;
    paintPriorityButtons();
    savePrefs();
    return true;
  }
  function ensurePriorityButtons() {
    const select = $('r7-order-priority');
    if (!select) return false;
    let wrap = $('r7-order-priority-buttons');
    if (!wrap) {
      wrap = doc.createElement('div');
      wrap.id = 'r7-order-priority-buttons';
      wrap.setAttribute('role', 'group');
      wrap.setAttribute('aria-labelledby', 'r7-order-priority-label');
      wrap.innerHTML = '<button type="button" data-priority="urgent" aria-pressed="false">🔴 عاجل</button>' +
        '<button type="button" data-priority="fast" aria-pressed="false">🟠 سريع</button>' +
        '<button type="button" data-priority="normal" aria-pressed="false">⚪ عادي</button>';
      select.insertAdjacentElement('afterend', wrap);
    }
    if (!wrap.dataset.r7Bound) {
      wrap.dataset.r7Bound = '1';
      wrap.addEventListener('click', event => {
        const button = event.target?.closest?.('button[data-priority]');
        const value = button?.getAttribute?.('data-priority') || button?.dataset?.priority;
        if (value) setPriority(value);
      });
    }
    select.setAttribute('aria-hidden', 'true');
    select.tabIndex = -1;
    paintPriorityButtons();
    return true;
  }


  function paintFulfillmentButtons() {
    const select = $('r7-order-fulfillment'); const wrap = $('r7-order-fulfillment-buttons'); if (!select || !wrap) return;
    const value = allowedFulfillment.has(select.value) ? select.value : 'delivery';
    wrap.querySelectorAll('button[data-fulfillment]').forEach(button => { const selected = button.getAttribute('data-fulfillment') === value; button.setAttribute('aria-pressed', String(selected)); button.style.opacity = selected ? '1' : '.78'; });
  }
  function setFulfillment(value) {
    if (!allowedFulfillment.has(value)) return false; const select = $('r7-order-fulfillment'); if (!select) return false;
    select.value = value; state.fulfillment = value; paintFulfillmentButtons(); savePrefs(); updateMode(); return true;
  }
  function ensureFulfillmentButtons() {
    const select = $('r7-order-fulfillment'); if (!select) return false; let wrap = $('r7-order-fulfillment-buttons');
    if (!wrap) { wrap = doc.createElement('div'); wrap.id = 'r7-order-fulfillment-buttons'; wrap.setAttribute('role','group'); wrap.setAttribute('aria-label','نوع الطلب'); select.insertAdjacentElement('afterend',wrap); }
    if (!wrap.querySelector('button[data-fulfillment]')) wrap.innerHTML = '<button type="button" data-fulfillment="local" aria-pressed="false">محلي</button><button type="button" data-fulfillment="delivery" aria-pressed="false">توصيل</button><button type="button" data-fulfillment="takeaway" aria-pressed="false">استلام من الفرع</button>';
    if (!wrap.dataset.r7Bound) { wrap.dataset.r7Bound='1'; wrap.addEventListener('click',event=>{const button=event.target?.closest?.('button[data-fulfillment]');const value=button?.getAttribute?.('data-fulfillment');if(value)setFulfillment(value);}); }
    select.setAttribute('aria-hidden','true'); select.tabIndex=-1; paintFulfillmentButtons(); return true;
  }

  function ensureControls() {
    const cart = $('tab-cart');
    const branch = $('checkout-branch-v21');
    if (!cart || !branch) return false;
    let panel = $('r7-order-workflow-panel');
    if (!panel) {
      panel = doc.createElement('section');
      panel.id = 'r7-order-workflow-panel';
      panel.dir = 'rtl';
      panel.style.cssText = 'margin:12px 0;padding:12px;border:1px solid rgba(212,175,55,.45);border-radius:13px;background:#0b1422;color:#fff;display:grid;gap:10px;';
      panel.innerHTML = '<div style="font-weight:900;color:#f5d76e;font-size:13px">طريقة استلام الطلب</div>' +
        '<label for="r7-order-fulfillment" style="font-size:11px;color:#cbd5e1">حدد طريقة استلام طلبك</label>' +
        '<select id="r7-order-fulfillment" style="width:100%;padding:10px;border-radius:9px;background:#050b15;color:#fff;border:1px solid #475569;font-size:12px">' +
        '<option value="local">محلي — داخل الفرع</option><option value="takeaway">سفري — استلام من الفرع</option><option value="delivery">توصيل إلى العنوان</option></select>' +
        '<div id="r7-delivery-fee-wrap"><label for="r7-order-delivery-fee" style="font-size:11px;color:#f5d76e;font-weight:900">اكتب المبلغ الذي تقترحه لرسوم التوصيل (ريال)</label>' +
        '<input id="r7-order-delivery-fee" type="number" inputmode="numeric" min="0" max="100000" step="1" required placeholder="اكتب 0 إذا كان التوصيل مجانياً" autocomplete="off">' +
        '<p id="r7-delivery-fee-warning">تنبيه: التوصيل مجاني في شارع مجاهد والمناطق القريبة من موقع العمل. إذا كان موقعك ضمن هذه المناطق فاكتب 0 ريال. أما المواقع الأبعد فاكتب المبلغ الذي تقترحه بدقة بعد تحديد موقعك. لا توجد تعرفة ثابتة؛ تراجع الإدارة الموقع والمبلغ قبل قبول الطلب، وقد تلغي الطلب إذا كان المبلغ غير كافٍ.</p></div>' +
        '<div id="r7-order-priority-label" style="font-size:11px;color:#cbd5e1;font-weight:900">اختر أولوية تجهيز الطلب</div>' +
        '<select id="r7-order-priority" style="width:100%;padding:10px;border-radius:9px;background:#050b15;color:#fff;border:1px solid #475569;font-size:12px">' +
        '<option value="normal">عادي</option><option value="fast">سريع</option><option value="urgent">عاجل</option></select>' +
        '<p id="r7-order-workflow-note" role="status" style="font-size:10px;line-height:1.8;color:#fcd34d;margin:0"></p>';
      branch.insertAdjacentElement('afterend', panel);
    }
    let feeWrap = $('r7-delivery-fee-wrap');
    if (!feeWrap) {
      feeWrap = doc.createElement('div'); feeWrap.id = 'r7-delivery-fee-wrap';
      feeWrap.innerHTML = '<label for="r7-order-delivery-fee">اكتب المبلغ الذي تقترحه لرسوم التوصيل (ريال)</label><input id="r7-order-delivery-fee" type="number" inputmode="numeric" min="0" max="100000" step="1" required placeholder="اكتب 0 إذا كان التوصيل مجانياً"><p id="r7-delivery-fee-warning">تنبيه: التوصيل مجاني في شارع مجاهد والمناطق القريبة من موقع العمل. إذا كان موقعك ضمن هذه المناطق فاكتب 0 ريال. أما المواقع الأبعد فاكتب المبلغ الذي تقترحه بدقة بعد تحديد موقعك. لا توجد تعرفة ثابتة؛ تراجع الإدارة الموقع والمبلغ قبل قبول الطلب، وقد تلغي الطلب إذا كان المبلغ غير كافٍ.</p>';
      const priorityLabel = panel.querySelector('label[for="r7-order-priority"]');
      if (priorityLabel) panel.insertBefore(feeWrap, priorityLabel); else panel.appendChild(feeWrap);
    }
    const prefs = loadPrefs();
    const fulfillment = $('r7-order-fulfillment');
    const priority = $('r7-order-priority');
    const feeInput = $('r7-order-delivery-fee');
    if (!fulfillment || !priority || !feeInput) return false;
    if (!fulfillment.dataset.r7Bound) { fulfillment.dataset.r7Bound = '1'; fulfillment.addEventListener('change', updateMode); }
    if (!priority.dataset.r7Bound) { priority.dataset.r7Bound = '1'; priority.addEventListener('change', () => { paintPriorityButtons(); savePrefs(); }); }
    if (!feeInput.dataset.r8Bound) {
      feeInput.dataset.r8Bound = '1';
      feeInput.addEventListener('input', () => root.updateCartDisplay?.());
      feeInput.addEventListener('change', () => root.updateCartDisplay?.());
    }
    if (!branch.dataset.r8FeeBound) {
      branch.dataset.r8FeeBound = '1';
      branch.addEventListener('change', () => root.updateCartDisplay?.());
    }
    if (allowedFulfillment.has(prefs.fulfillment)) fulfillment.value = prefs.fulfillment;
    else fulfillment.value = 'delivery';
    if (allowedPriority.has(prefs.priority)) priority.value = prefs.priority;
    else priority.value = 'normal';
    ensureFulfillmentButtons();
    ensurePriorityButtons();
    updateMode();
    installBrandStyles();
    wrapCartTotal();
    root.updateCartDisplay?.();
    return true;
  }
  function syncCashPaymentButtons() {
    const mode = allowedFulfillment.has($('r7-order-fulfillment')?.value) ? $('r7-order-fulfillment').value : 'delivery';
    const pickup = mode === 'local' || mode === 'takeaway';
    const deliveryCash = $('aseel-cash-on-delivery');
    const branchCash = $('aseel-cash-at-branch');
    if (deliveryCash) {
      deliveryCash.hidden = pickup;
      deliveryCash.setAttribute('aria-hidden', String(pickup));
      deliveryCash.style.display = pickup ? 'none' : '';
    }
    if (branchCash) {
      branchCash.hidden = !pickup;
      branchCash.setAttribute('aria-hidden', String(!pickup));
      branchCash.style.display = pickup ? '' : 'none';
    }
    const selected = String($('selected-wallet-text')?.textContent || '').replace(/^الدفع:\s*/, '').trim();
    if (pickup && /^(?:كاش عند التوصيل|نقداً عند التوصيل|نقدا عند التوصيل)$/.test(selected)) {
      root.selectWallet?.('نقداً عند الاستلام من الفرع');
    } else if (!pickup && /^(?:نقداً عند الاستلام من الفرع|كاش عند الاستلام من الفرع)$/.test(selected)) {
      root.selectWallet?.('كاش عند التوصيل');
    }
  }
  function updateMode() {
    const mode = allowedFulfillment.has($('r7-order-fulfillment')?.value) ? $('r7-order-fulfillment').value : 'delivery';
    const address = $('c-address');
    const fee = $('checkout-delivery-fee-v21');
    const note = $('r7-order-workflow-note');
    const feeWrap = $('r7-delivery-fee-wrap');
    const feeInput = $('r7-order-delivery-fee');
    const noDelivery = mode !== 'delivery';
    const modeLabel = mode === 'takeaway' ? 'سفري — استلام من الفرع' : mode === 'local' ? 'محلي — داخل الفرع' : 'توصيل إلى العنوان';
    paintFulfillmentButtons();
    if (address) {
      address.readOnly = noDelivery;
      address.setAttribute('aria-readonly', String(noDelivery));
      address.placeholder = mode === 'takeaway' ? 'سيُجهز الطلب سفرياً للاستلام من الفرع المحدد.' : mode === 'local' ? 'طلب محلي داخل الفرع — اختر الفرع.' : 'العنوان بالتفصيل (صنعاء - شارع مجاهد أو الأماكن المجاورة...)';
      address.setAttribute('data-fulfillment-label', modeLabel);
    }
    if (feeWrap) feeWrap.hidden = noDelivery;
    if (feeInput) { feeInput.disabled = noDelivery; feeInput.required = !noDelivery; if (noDelivery) feeInput.value = ''; }
    if (note) note.textContent = mode === 'takeaway'
      ? 'طلب سفري: اختر الفرع الذي ستستلم منه. لا تُضاف رسوم توصيل.'
      : mode === 'local'
        ? 'طلب محلي داخل الفرع: اختر الفرع. لا تُضاف رسوم توصيل.'
        : 'للتوصيل إلى العنوان: التوصيل مجاني في شارع مجاهد والمناطق القريبة من موقع العمل؛ اكتب 0 إذا كان موقعك ضمنها. للمواقع الأبعد اكتب المبلغ الذي تقترحه بعد تحديد موقعك، وستراجع الإدارة الموقع والمبلغ قبل القبول.';
    if (fee && noDelivery) fee.textContent = modeLabel + ' — لا توجد رسوم توصيل.';
    else if (fee && typeof root.updateCheckoutBranchV21 === 'function') { try { root.updateCheckoutBranchV21(); } catch (_) {} }
    savePrefs();
    syncCashPaymentButtons();
    state.fulfillment = mode;
    state.priority = allowedPriority.has($('r7-order-priority')?.value) ? $('r7-order-priority').value : 'normal';
    paintPriorityButtons();
    root.updateCartDisplay?.();
  }
  function boot() {
    if (ensureControls()) { state.status = 'ready'; return true; }
    state.status = 'waiting-cart-or-branch-control';
    return false;
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', boot, { once: true }); else boot();
  if (typeof root.switchTab === 'function' && !root.switchTab.__r7OrderWorkflow) {
    const original = root.switchTab;
    const wrapped = function(tab) { const out = original.apply(this, arguments); if (String(tab) === 'cart') boot(); return out; };
    wrapped.__r7OrderWorkflow = true; root.switchTab = wrapped; try { switchTab = wrapped; } catch (_) {}
  }
  if (root.MutationObserver) {
    const observer = new root.MutationObserver(() => { if (state.status !== 'ready') boot(); });
    observer.observe(doc.getElementById('tab-cart') || doc.body, { childList: true, subtree: true });
    state.observer = observer;
  }
  state.ensure = boot; state.updateMode = updateMode; state.syncCashPaymentButtons = syncCashPaymentButtons; state.feeValue = feeValue; state.setPriority = setPriority; state.paintPriorityButtons = paintPriorityButtons; state.setFulfillment = setFulfillment; state.paintFulfillmentButtons = paintFulfillmentButtons;
  state.fulfillmentLabel = value => value === 'takeaway' ? 'سفري — استلام من الفرع' : value === 'local' ? 'محلي — داخل الفرع' : 'توصيل إلى العنوان';
  state.serverFulfillmentType = value => allowedFulfillment.has(value) ? value : 'delivery';
  state.validateDeliveryFee = value => /^\d{1,6}$/.test(String(value ?? '').trim()) && Number.isSafeInteger(Number(value)) && Number(value) >= 0 && Number(value) <= 100000;
  state.status = state.status === 'ready' ? 'ready' : 'waiting';
})(typeof window !== 'undefined' ? window : globalThis, typeof document !== 'undefined' ? document : null);
