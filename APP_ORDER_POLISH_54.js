/* Al-Mutamayiz Al-Aseel — item customization, free flavors, and on-request pricing polish.
 * Release 55.0.0 carries forward P10.4 item customization. Free add-ons are validated by Supabase on order creation.
 * Customer-entered amounts are proposals only; owner confirmation remains required.
 */
(function installOrderPolish(root, doc) {
  'use strict';
  if (!root || !doc || root.__ASEEL_ORDER_POLISH_54__) return;

  const state = root.__ASEEL_ORDER_POLISH_54__ = {
    version: '55.12.1-loop-safe-dialog-render',
    status: 'initializing',
    freeAddons: [],
    selectedFree: new Set(),
    lastError: null,
    commitBusy: false,
    commitLockUntil: 0
  };
  const FREE_FALLBACK = [
    'سحاوق عدني', 'بسباس حيمي', 'بسباس مكسيكي (سبايسي)', 'كاتشب', 'شطة',
    'مايونيز (ثومية)', 'بهارات', 'كمون', 'ملح', 'بسباس أحمر (بارد)', 'صوص', 'سلطة'
  ];
  // The server validates these legacy base-flavor names in create_order_core_v52.
  // The live flavors table may be empty; keep these established options available.
  const BASE_FLAVOR_FALLBACK = ['شطة', 'ثومة', 'سحاوق عدني', 'كمون', 'ملح'];
  state.freeAddons = FREE_FALLBACK.map((name, i) => ({ id: `fallback-${i}`, name, price: 0, sort_order: i + 1 }));
  const $ = id => doc.getElementById(id);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
  const cartItems = () => {
    try { return Array.isArray(cart) ? cart : []; } catch (_) { return []; }
  };
  const api = () => root.v31V22API || null;
  const custom = () => { try { return api()?.getCustomization?.() || null; } catch (_) { return null; } };
  const currentItem = () => custom()?.item || null;
  const formatYER = value => `${Math.round(Number(value) || 0).toLocaleString('en-US')} ريال`;
  function priceRule(item) {
    const text = `${String(item?.name || '')} ${String(item?.description || '')}`;
    const variableMinimum = /100\s*ريال\s*(?:وما\s*فوق|فما\s*فوق)|من\s*100\s*ريال\s*وما\s*فوق/.test(text);
    const base = Math.max(0, Number(item?.price) || 0);
    return { enabled: base === 0 || variableMinimum, minimum: Math.max(base || 1, variableMinimum ? 100 : 1) };
  }

  async function loadFreeAddons() {
    const client = root.supabaseClientV45 || null;
    if (!client?.from) {
      state.status = 'ready-local-fallback';
      renderFreeOptions();
      return state.freeAddons;
    }
    try {
      const { data, error } = await client.from('menu_addons')
        .select('id,name,price,sort_order,is_active,addon_group')
        .eq('addon_group', 'free').eq('is_active', true)
        .order('sort_order', { ascending: true }).limit(50);
      if (error) throw error;
      if (!Array.isArray(data)) throw new Error('free_addons_invalid_response');
      const seenNames = new Set();
      state.freeAddons = data
        .filter(row => row && row.is_active === true && row.addon_group === 'free' && Number(row.price) === 0 && String(row.name || '').trim())
        .map(row => ({ id: row.id, name: String(row.name).trim(), price: 0, sort_order: Number(row.sort_order) || 0 }))
        .filter(row => { const key = row.name.normalize('NFKC').trim().toLocaleLowerCase(); if (seenNames.has(key)) return false; seenNames.add(key); return true; });
      if (!state.freeAddons.length) throw new Error('no_active_free_addons');
      state.lastError = '';
      state.status = 'ready-cloud';
    } catch (error) {
      state.lastError = String(error?.message || error || 'free_addons_load_failed');
      // The already-rendered known catalog stays visible; never replace it with a blank box.
      if (!state.freeAddons.length) state.freeAddons = FREE_FALLBACK.map((name, i) => ({ id: `fallback-${i}`, name, price: 0, sort_order: i + 1 }));
      state.status = 'ready-local-fallback';
    }
    const modal = $('v22-item-modal');
    if (modal && !modal.classList.contains('hidden')) renderFreeOptions();
    return state.freeAddons;
  }

  function eligibleFreeAddons(item) {
    const category = String(item?.category || item?.category_name || '').toLowerCase();
    const name = String(item?.name || '');
    const description = String(item?.description || '');
    const text = `${name} ${description}`;
    const isRamadan = category === 'ramadan-day' || /سمبوس|سامبوس|عصير ليمون|عصر فواكه|رمضان/.test(text);
    const isDrink = /drink|beverage|مشروب|عصير|ليمون|شاهي|شاي|قلاصات شاهي|قلاص شاهي|قهوة|ماء|tea|coffee|juice/i.test(`${category} ${text}`);
    const isCheeseOnly = /جبن\s*مثلث|جبنة\s*مثلث|مثلث.*جبن/.test(text);
    if (isRamadan || isDrink || isCheeseOnly) return [];
    const isEgg = /egg|بيض/.test(`${category} ${text}`);
    const isFalafelItem = /فلافل|falafel/i.test(text);
    const isFalafelSandwich = isFalafelItem && /سندوتش|ساندوتش|سندويتش|ساندويتش|sandwich/i.test(text);
    const isFalafelPlate = isFalafelItem && /صحن|طبق|plate|dish/i.test(text);
    const freeSaladAllowed = isFalafelSandwich || isFalafelPlate;
    let eligible = state.freeAddons.filter(row => {
      const addonName = String(row?.name || '').normalize('NFKC').trim();
      if (/سلطة|سلطه/.test(addonName)) return freeSaladAllowed;
      return true;
    });
    if (isEgg) eligible = eligible.filter(row => /بسباس|شطة|ملح|بهارات/.test(row.name));
    return eligible;
  }
  function renderFreeOptions() {
    const box = $('v41-item-station-options');
    if (!box) return;
    const item = currentItem();
    const allowed = eligibleFreeAddons(item);
    const section = $('v41-item-station');
    if (!allowed.length) {
      state.selectedFree.clear();
      if (section) section.hidden = true;
      if (box.dataset.v55FreeMarkupKey !== 'empty') {
        box.innerHTML = '';
        box.dataset.v55FreeMarkupKey = 'empty';
      }
      return;
    }
    if (section) section.hidden = false;
    const allowedNames = new Set(allowed.map(row => row.name));
    [...state.selectedFree].forEach(name => { if (!allowedNames.has(name)) state.selectedFree.delete(name); });
    if (!state.freeAddons.length) {
      const emptyMarkup = '<p class="text-xs text-amber-200" role="status">لا توجد إضافات مجانية نشطة حالياً. يمكنك متابعة الطلب دون اختيار إضافات.</p>';
      if (box.dataset.v55FreeMarkupKey !== 'no-active-addons') {
        box.innerHTML = emptyMarkup;
        box.dataset.v55FreeMarkupKey = 'no-active-addons';
      }
      return;
    }
    const seen = new Set();
    const uniqueRows = allowed.filter(row => { const key = String(row.name || '').normalize('NFKC').trim().toLocaleLowerCase(); if (!key || seen.has(key)) return false; seen.add(key); return true; });
    const nextMarkup = uniqueRows.map(row => {
      const selected = state.selectedFree.has(String(row.name));
      return `<button type="button" class="v41-station-chip ${selected ? 'selected' : ''}" data-v55-free-option="${esc(row.name)}" aria-pressed="${selected ? 'true' : 'false'}">${selected ? '✓ ' : ''}${esc(row.name)}</button>`;
    }).join('');
    // Use a stable render key instead of comparing browser-serialized innerHTML.
    // The dialog observer also sees descendants of this box; comparing innerHTML
    // was not stable in WebView and caused an endless remove/recreate loop.
    const markupKey = JSON.stringify([
      String(item?.id ?? item?.name ?? 'unknown'),
      uniqueRows.map(row => [String(row.id ?? ''), String(row.name || '')]),
      [...state.selectedFree].map(String).sort()
    ]);
    if (box.dataset.v55FreeMarkupKey !== markupKey) {
      box.innerHTML = nextMarkup;
      box.dataset.v55FreeMarkupKey = markupKey;
    }
    const status = $('v41-free-addon-status');
    const nextStatus = state.status === 'ready-cloud'
      ? `تم تحميل ${allowed.length} إضافة مناسبة لهذا الصنف.`
      : (state.status === 'ready-local-fallback' ? 'تظهر القائمة المحفوظة على الجهاز؛ ستتحدث من السحابة عند توفر الاتصال.' : 'يتم تجهيز قائمة الإضافات…');
    if (status && status.textContent !== nextStatus) status.textContent = nextStatus;
    box.querySelectorAll('[data-v55-free-option]').forEach(button => {
      if (button.dataset.v55FreeBound === '1') return;
      button.dataset.v55FreeBound = '1';
      button.addEventListener('click', () => {
      const name = button.dataset.v55FreeOption;
      if (state.selectedFree.has(name)) state.selectedFree.delete(name);
      else state.selectedFree.add(name);
      renderFreeOptions();
      });
    });
    const all = $('v41-station-all');
    const none = $('v41-station-none');
    if (all) all.onclick = () => { state.selectedFree = new Set(eligibleFreeAddons(currentItem()).map(row => row.name)); renderFreeOptions(); };
    if (none) none.onclick = () => { state.selectedFree.clear(); renderFreeOptions(); };
  }

  function ensureProposedPriceBox(sheet, item) {
    const old = $('v55-proposed-price-box');
    const rule = priceRule(item);
    const isOnRequest = rule.enabled;
    if (!isOnRequest) { old?.remove(); return; }
    let box = old;
    if (!box) {
      box = doc.createElement('section');
      box.id = 'v55-proposed-price-box';
      box.dir = 'rtl';
      box.style.cssText = 'margin:12px 0;padding:12px;border:1px solid rgba(245,190,60,.65);border-radius:13px;background:rgba(120,75,10,.15)';
      box.innerHTML = '<label for="v55-proposed-price" style="display:block;font-weight:900;color:#f7d879;font-size:13px;margin-bottom:7px">اكتب المبلغ الذي تقترحه للصنف (بالريال)</label>' +
        `<input id="v55-proposed-price" type="number" inputmode="numeric" min="${rule.minimum}" max="1000000" step="1" autocomplete="off" placeholder="مثال: ${rule.minimum === 100 ? '150' : '500'}" style="width:100%;min-height:46px;padding:10px 12px;border-radius:10px;border:1px solid #9a7834;background:#080e18;color:#fff;font-weight:900;font-size:16px">` +
        `<p style="margin-top:7px;color:#fde7ad;font-size:11px;line-height:1.8">${rule.minimum > 1 ? `الحد الأدنى ${rule.minimum} ريال. ` : ''}هذا مبلغ تقترحه أنت، وليس سعراً نهائياً. ستراجعه الإدارة وتؤكده قبل تجهيز الطلب.</p>`;
      const titleRow = sheet.firstElementChild;
      if (titleRow) titleRow.insertAdjacentElement('afterend', box);
      else sheet.insertBefore(box, sheet.firstChild);
    }
    const input = $('v55-proposed-price');
    const label = box.querySelector('label[for="v55-proposed-price"]');
    const note = box.querySelector('p');
    if (input) {
      input.min = String(rule.minimum);
      input.max = '1000000';
      input.placeholder = `مثال: ${rule.minimum === 100 ? '150' : '500'}`;
      const labelText = 'اكتب المبلغ الذي تقترحه للصنف (بالريال)';
      const noteText = `${rule.minimum > 1 ? `الحد الأدنى ${rule.minimum} ريال. ` : ''}هذا مبلغ تقترحه أنت، وليس سعراً نهائياً. ستراجعه الإدارة وتؤكده قبل تجهيز الطلب.`;
      if (label && label.textContent !== labelText) label.textContent = labelText;
      if (note && note.textContent !== noteText) note.textContent = noteText;
    }
    const itemKey = String(item?.id ?? item?.name ?? 'unknown');
    if (box.dataset.itemKey !== itemKey) {
      box.dataset.itemKey = itemKey;
      if (input) input.value = '';
    }
    const customLine = cartItems().find(row => String(row.id) === String(item.id) && row.priceIsCustomerProposed);
    if (input && customLine && Number(customLine.customerProposedPrice) > 0 && input.value !== String(customLine.customerProposedPrice)) {
      input.value = String(customLine.customerProposedPrice);
    }
  }

  function cleanLegacyFlavorAndExtras(sheet) {
    // The old radio labelled "بدون نكهة" duplicated the real free-addons chooser.
    const radio = sheet.querySelector('input[name="v22-base-flavor"]');
    const radioSection = radio?.closest('.mt-4');
    if (radioSection) radioSection.remove();
    else if (radio) radio.closest('label')?.parentElement?.remove();

    // The old local extras list was stale and duplicated the live paid-addons panel.
    [...sheet.querySelectorAll('h4')].forEach(heading => {
      if (/الإضافات الزيادة|إضافات زيادة/.test(heading.textContent || '')) {
        const section = heading.closest('.mt-4') || heading.parentElement;
        if (section && section !== sheet) section.remove();
      }
    });

    const intro = [...sheet.querySelectorAll('p')].find(p => /تحديد النكهة|إضافة الصنف كما هو/.test(p.textContent || ''));
    if (intro) intro.textContent = 'اختر النكهات والإضافات المجانية التي تريدها. ويمكنك تركها دون اختيار.';
  }

  function ensureFreeStationSection(sheet) {
    let section = $('v41-item-station');
    if (section && sheet.contains(section)) return section;
    section = doc.createElement('section');
    section.id = 'v41-item-station';
    section.className = 'v41-item-station';
    section.innerHTML = '<div class="v41-addons-heading"><img src="assets/originals/addons-sauces.webp" alt="" width="26" height="26" loading="lazy" decoding="async" style="width:26px;height:26px;max-width:26px;max-height:26px;object-fit:contain;flex:0 0 26px;border-radius:7px"><h4>النكهات والإضافات المجانية</h4></div><p>اختر ما تحب، ويمكنك اختيار أكثر من إضافة.</p><p id="v41-free-addon-status" role="status" aria-live="polite"></p><div id="v41-item-station-options" aria-live="polite"></div><div class="v41-station-controls"><button type="button" id="v41-station-all">اختيار الكل</button><button type="button" id="v41-station-none">إلغاء الكل</button></div>';
    const proposed = $('v55-proposed-price-box');
    const titleRow = sheet.firstElementChild;
    const anchor = proposed && sheet.contains(proposed) ? proposed : titleRow;
    if (anchor) anchor.insertAdjacentElement('afterend', section);
    else sheet.appendChild(section);
    return section;
  }

  function polishDialog() {
    const modal = $('v22-item-modal');
    if (!modal || modal.classList.contains('hidden')) return false;
    const sheet = modal.querySelector('.v22-sheet');
    const item = currentItem();
    if (!sheet || !item) return false;
    cleanLegacyFlavorAndExtras(sheet);
    ensureProposedPriceBox(sheet, item);
    const section = ensureFreeStationSection(sheet);
    const heading = section.querySelector('h4');
    const headingText = 'النكهات والإضافات المجانية';
    if (heading && heading.textContent !== headingText) heading.textContent = headingText;
    const note = section.querySelector('p');
    const noteText = 'اختر شطة أو كاتشب أو سحاوق أو أي إضافة مجانية. يمكنك اختيار أكثر من نوع أو تركها دون اختيار.';
    if (note && note.textContent !== noteText) note.textContent = noteText;
    renderFreeOptions();
    return true;
  }

  function bindDialogObserver() {
    const modal = $('v22-item-modal');
    if (!modal || modal.dataset.v55PolishObserver === '1') return;
    modal.dataset.v55PolishObserver = '1';
    let scheduled = false;
    const observer = new MutationObserver(records => {
      // Ignore mutations produced inside the free-options renderer itself.
      // Re-polishing those nodes re-renders the same buttons and can starve the WebView.
      const relevant = records.some(record => {
        const target = record.target?.nodeType === 1 ? record.target : record.target?.parentElement;
        if (target?.closest?.('#v41-item-station-options, #v41-free-addon-status')) return false;
        return true;
      });
      if (!relevant || scheduled || modal.classList.contains('hidden')) return;
      scheduled = true;
      root.requestAnimationFrame(() => {
        scheduled = false;
        if (!modal.classList.contains('hidden')) polishDialog();
      });
    });
    modal.__v55PolishObserver = observer;
    observer.observe(modal, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
  }

  function wrapOpen(name) {
    const original = root[name];
    if (typeof original !== 'function' || original.__v54OrderOpenWrapped) return;
    const wrapped = function () {
      state.selectedFree.clear();
      const result = original.apply(this, arguments);
      root.setTimeout(() => { bindDialogObserver(); polishDialog(); }, 25);
      root.setTimeout(polishDialog, 90);
      return result;
    };
    wrapped.__v54OrderOpenWrapped = true;
    root[name] = wrapped;
  }

  function selectedFreeRows() {
    const selected = [...state.selectedFree];
    return selected.map(name => {
      const row = state.freeAddons.find(x => x.name === name);
      return { id: row?.id ?? null, name, quantity: 1, price: 0 };
    });
  }

  function wrapBridgeConfigure() {
    const bridge = api();
    const original = bridge?.configureItem;
    if (typeof original !== 'function' || original.__v54OrderOpenWrapped) return;
    const wrapped = function () {
      state.selectedFree.clear();
      const result = original.apply(this, arguments);
      root.setTimeout(() => { bindDialogObserver(); polishDialog(); }, 25);
      root.setTimeout(polishDialog, 90);
      return result;
    };
    wrapped.__v54OrderOpenWrapped = true;
    bridge.configureItem = wrapped;
  }

  function wrapCommit() {
    const original = root.v22CommitItem;
    if (typeof original !== 'function' || original.__v54OrderCommitWrapped) return;
    const wrapped = function () {
      if (state.commitBusy || Date.now() < state.commitLockUntil) return false;
      const config = custom();
      const item = config?.item || null;
      if (!item) return false;
      const rule = priceRule(item);
      const isOnRequest = rule.enabled;
      let proposed = null;
      if (isOnRequest) {
        const raw = String($('v55-proposed-price')?.value || '').trim();
        proposed = Number(raw);
        if (!/^\d{1,7}$/.test(raw) || !Number.isSafeInteger(proposed) || proposed < rule.minimum || proposed > 1000000) {
          alert(`هذا الصنف حسب الطلب. اكتب مبلغاً صحيحاً لا يقل عن ${rule.minimum} ريال قبل إضافته إلى السلة.`);
          $('v55-proposed-price')?.focus();
          return false;
        }
      }
      const free = selectedFreeRows();
      const selectedFlavor = config?.selectedFlavor ? {
        id: config.selectedFlavor.id ?? null,
        name: String(config.selectedFlavor.name || '').trim(),
        price: Math.max(0, Number(config.selectedFlavor.price) || 0)
      } : null;
      const before = cartItems().length;
      state.commitBusy = true;
      state.commitLockUntil = Date.now() + 450;
      try {
        const result = original.apply(this, arguments);
        const items = cartItems();
        if (items.length > before) {
          const line = items[items.length - 1];
          line.baseFlavor = selectedFlavor?.name || '';
          line.baseFlavorId = selectedFlavor?.id ?? null;
          line.baseFlavorPrice = selectedFlavor?.price || 0;
          // Keep free add-ons in exactly one payload field. The legacy `station`
          // field is reserved for non-add-on metadata such as salad preparation.
          line.extras = free;
          line.station = Array.isArray(line.station) ? line.station.filter(x => /^نوع السلطة[:：]/.test(String(x || '').trim())) : [];
          line.customerProposedPrice = isOnRequest ? proposed : null;
          line.priceIsCustomerProposed = isOnRequest;
          if (isOnRequest) line.price = proposed;
          else line.price = Number(item?.price) || Number(line.price) || 0;
          try { api()?.persistCart?.(); } catch (_) {}
          try { root.updateCartDisplay?.(); } catch (_) {}
          state.status = 'item-added';
        }
        state.selectedFree.clear();
        return result;
      } finally {
        state.selectedFree.clear();
        state.commitBusy = false;
      }
    };
    wrapped.__v54OrderCommitWrapped = true;
    root.v22CommitItem = wrapped;
  }

  function wrapOrderSnapshot() {
    const bridge = api();
    if (!bridge || typeof bridge.orderRowsSnapshot !== 'function' || bridge.orderRowsSnapshot.__v54OrderSnapshotWrapped) return;
    const original = bridge.orderRowsSnapshot.bind(bridge);
    const wrapped = function () {
      const rows = original();
      const items = cartItems();
      return (Array.isArray(rows) ? rows : []).map((row, index) => {
        const line = items[index] || {};
        const extras = Array.isArray(line.extras) ? line.extras.filter(x => Number(x.quantity) > 0).map(x => ({
          id: x.id ?? null, name: String(x.name || ''), quantity: Number(x.quantity) || 1, price: 0
        })) : [];
        const fullUnit = Number(bridge.lineUnit?.(line) ?? line.price) || 0;
        const paidItemUnit = (Array.isArray(line.paidItemAddons) ? line.paidItemAddons : []).reduce((sum, addon) => sum + (Number(addon.price) || 0) * (Number(addon.quantity) || 0), 0);
        // Paid product add-ons are sent separately in paid_addons and added once by the order RPC.
        // Keep this item snapshot's base line total free of those add-ons to avoid charging twice.
        const unit = Math.max(0, fullUnit - paidItemUnit);
        const quantity = Math.max(1, Number(line.quantity) || 1);
        return {
          ...row,
          base_flavor: String(line.baseFlavor || ''),
          base_flavor_id: line.baseFlavorId ?? null,
          base_flavor_price: Math.max(0, Number(line.baseFlavorPrice) || 0),
          extras,
          free_addons: extras,
          station: (() => {
            const prep = Array.isArray(line.station) ? line.station.filter(value => /^نوع السلطة[:：]/.test(String(value || '').trim())) : [];
            if (line.saladType && !prep.some(value => String(value).replace(/^نوع السلطة[:：]\s*/, '').trim() === String(line.saladType).trim())) prep.push('نوع السلطة: ' + String(line.saladType).trim());
            return [...new Set(prep)];
          })(),
          salad_type: line.saladType || null,
          price: Number(line.price) || 0,
          unit_price: unit,
          line_total: unit * quantity,
          customer_proposed_price: line.priceIsCustomerProposed === true ? Number(line.customerProposedPrice) : null,
          price_is_customer_proposed: line.priceIsCustomerProposed === true
        };
      });
    };
    wrapped.__v54OrderSnapshotWrapped = true;
    bridge.orderRowsSnapshot = wrapped;
  }

  function retireLegacyCartStation() {
    $('v22-station')?.remove();
    const old = root.renderStation;
    if (typeof old === 'function' && !old.__v5491Retired) {
      const wrapped = function () { $('v22-station')?.remove(); return false; };
      wrapped.__v5491Retired = true;
      root.renderStation = wrapped;
      try { renderStation = wrapped; } catch (_) {}
    }
  }

  function wrapCartRenderer() {
    const original = root.updateCartDisplay;
    if (typeof original !== 'function' || original.__v54OrderCartWrapped) return;
    const wrapped = function () {
      const result = original.apply(this, arguments);
      const lines = [...doc.querySelectorAll('#cart-items-list .v22-cart-line')];
      const items = cartItems();
      lines.forEach((line, index) => {
        const item = items[index];
        const meta = line.querySelector('.v22-mods');
        if (!item || !meta) return;
        const free = Array.isArray(item.extras) ? item.extras.filter(x => Number(x.quantity) > 0) : [];
        const freeText = free.map(x => `${esc(x.name)}${Number(x.quantity) > 1 ? ` × ${Number(x.quantity)}` : ''}`).join('، ') || 'لم يتم اختيار إضافة مجانية';
        const flavorText = item.baseFlavor ? `نكهة الصنف: ${esc(item.baseFlavor)}${Number(item.baseFlavorPrice) > 0 ? ` (+${formatYER(item.baseFlavorPrice)})` : ''}<br>` : '';
        const branch = item.branchName || 'لم يحدد';
        const saladText = item.saladType ? `<br>نوع السلطة: ${esc(item.saladType)}` : '';
        const proposed = item.priceIsCustomerProposed === true && Number(item.customerProposedPrice) > 0
          ? `<br><span style="color:#fcd34d">مبلغ مقترح من العميل: ${formatYER(item.customerProposedPrice)} — بانتظار تأكيد الإدارة</span>` : '';
        meta.innerHTML = `${flavorText}الإضافات المجانية: ${esc(freeText)}${saladText}<br>الفرع: ${esc(branch)}${proposed}`;
      });
      const paidToggle = $('v41-paid-addon-toggle');
      const paidLabel = paidToggle?.querySelector('span');
      if (paidLabel) paidLabel.textContent = 'إضافات';
      const paidNote = doc.querySelector('#v41-paid-addon-content .v41-paid-note');
      if (paidNote) paidNote.textContent = 'هذه إضافات اختيارية مدفوعة. يظهر سعر كل إضافة قبل التأكيد، وتُجهز في كيس جانبي أو مع الطلب بحسب إعدادها.';
      const paidTotal = doc.querySelector('#v41-paid-total-value')?.parentElement;
      if (paidTotal) paidTotal.firstChild.textContent = 'إجمالي الإضافات: ';
      return result;
    };
    wrapped.__v54OrderCartWrapped = true;
    root.updateCartDisplay = wrapped;
  }

  // Expose only a diagnostic snapshot; no secrets or authentication data.
  root.v41RenderItemStation = () => { renderFreeOptions(); return true; };
  root.v41ResetItemStation = () => { state.selectedFree.clear(); renderFreeOptions(); return true; };
  root.v54ReloadFreeAddons = () => loadFreeAddons();
  root.v54SetFreeAddonCatalog = rows => {
    const seen = new Set();
    state.freeAddons = (Array.isArray(rows) ? rows : []).filter(row => row && row.is_active !== false && String(row.name || '').trim())
      .map((row, index) => ({ id: row.id ?? `owner-${index}`, name: String(row.name).trim(), price: 0, sort_order: Number(row.sort_order) || index + 1 }))
      .filter(row => { const key=row.name.normalize('NFKC').trim().toLowerCase(); if(seen.has(key))return false;seen.add(key);return true; });
    state.status = 'ready-cloud';
    renderFreeOptions();
    return state.freeAddons;
  };
  root.v54SelectedBaseFlavor = () => custom()?.selectedFlavor || null;
  root.v54OrderPolishStatus = () => ({
    version: state.version,
    status: state.status,
    freeAddonCount: state.freeAddons.length,
    freeAddonsSource: state.status === 'ready-cloud' ? 'Supabase menu_addons' : 'verified fallback list',
    lastError: state.lastError
  });

  async function init() {
    wrapOpen('v22ConfigureItem');
    wrapOpen('addToCart');
    wrapOpen('addMenuItemToCartV21');
    wrapBridgeConfigure();
    wrapCommit();
    wrapOrderSnapshot();
    wrapCartRenderer();
    retireLegacyCartStation();
    state.status = 'loading-cloud';
    renderFreeOptions();
    await loadFreeAddons();
    bindDialogObserver();
    if (doc.querySelector('#tab-cart.active')) root.updateCartDisplay?.();
    state.status = state.status === 'ready-cloud' ? 'ready-cloud' : 'ready-local-fallback';
  }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
  root.addEventListener('load', () => {
    retireLegacyCartStation();
    wrapOpen('v22ConfigureItem'); wrapOpen('addToCart'); wrapOpen('addMenuItemToCartV21');
    wrapBridgeConfigure(); wrapCommit(); wrapOrderSnapshot(); wrapCartRenderer(); bindDialogObserver();
    root.updateCartDisplay?.();
  }, { once: true });
})(typeof window !== 'undefined' ? window : globalThis, typeof document !== 'undefined' ? document : null);
