/* Al-Mutamayiz Al-Aseel — P10 cloud event bookings.
 * Guest-safe booking submission, server-side idempotency/rate limits, and owner-only AAL2 review.
 * Legacy local booking data is preserved; this module does not import or delete it.
 */
(function () {
  'use strict';
  if (window.__ASEEL_P10_CLOUD_BOOKINGS__) return;
  window.__ASEEL_P10_CLOUD_BOOKINGS__ = true;

  const $ = (id) => document.getElementById(id);
  const SB = () => window.supabaseClientV45 || window.supabaseClient || null;
  const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[ch]));
  const statuses = {
    pending: 'بانتظار مراجعة الإدارة',
    contacted: 'تم التواصل مع العميل',
    confirmed: 'تم تأكيد الحجز',
    cancelled: 'تم إلغاء الحجز',
    completed: 'اكتملت المناسبة'
  };
  const bookingKinds = ['الأفراح', 'العزائم', 'المواليد', 'المناسبات', 'فتح المشاريع'];
  const pendingBookingKey = 'alaseel_p10_pending_booking_request_v1';
  let ownerObserver = null;
  let loadFlight = null;
  let pageOffset = 0;
  let pageHasMore = false;
  let currentFilter = 'all';
  let cachedRows = [];

  function cloudOwnerActive() {
    return navigator.onLine === true && window.v45IsCloudOwner?.() === true && window.v21OwnerIsVerified?.() === true;
  }
  function feedback(text, isError = false) {
    const msg = $('v22-book-msg');
    if (msg) { msg.textContent = String(text || ''); msg.style.color = isError ? '#fca5a5' : '#86efac'; }
    const ownerMsg = $('p10-bookings-status');
    if (ownerMsg) { ownerMsg.textContent = String(text || ''); ownerMsg.style.color = isError ? '#fca5a5' : '#86efac'; }
    try { window.toastV46?.(text); } catch (_) {}
  }
  function uuid() {
    try { return crypto.randomUUID(); }
    catch (_) { return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); }); }
  }
  function asciiDigits(value) {
    return String(value || '').replace(/[٠-٩۰-۹]/g, d => String('٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹'.indexOf(d) % 10));
  }
  function adenDate() {
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Aden', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
    const get = (type) => parts.find(x => x.type === type)?.value || '';
    return `${get('year')}-${get('month')}-${get('day')}`;
  }
  function showFormMessage(form, text, error = false) {
    const output = form?.querySelector('#v22-book-msg');
    if (output) { output.textContent = text; output.style.color = error ? '#fca5a5' : '#86efac'; output.setAttribute('role', 'status'); }
  }
  async function bookingFingerprint(payload) {
    const canonical = JSON.stringify([
      String(payload.name || ''), String(payload.phone || ''), String(payload.kind || ''),
      String(payload.booking_date || ''), Number(payload.guest_count || 0), String(payload.notes || '')
    ]);
    try {
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonical));
      return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
    } catch (_) {
      // Fallback is for retry identity only; the server still validates the UUID and phone binding.
      let hash = 2166136261;
      for (let i = 0; i < canonical.length; i++) hash = Math.imul(hash ^ canonical.charCodeAt(i), 16777619);
      return (hash >>> 0).toString(16);
    }
  }
  async function persistentRequestId(payload, form) {
    const fingerprint = await bookingFingerprint(payload);
    try {
      const saved = JSON.parse(sessionStorage.getItem(pendingBookingKey) || 'null');
      if (saved && /^[0-9a-f-]{36}$/i.test(String(saved.id || '')) && saved.fingerprint === fingerprint && Date.now() - Number(saved.createdAt || 0) < 24 * 60 * 60 * 1000) {
        form.dataset.p10RequestId = saved.id;
        return saved.id;
      }
      const id = uuid();
      sessionStorage.setItem(pendingBookingKey, JSON.stringify({ id, fingerprint, createdAt: Date.now() }));
      form.dataset.p10RequestId = id;
      return id;
    } catch (_) {
      form.dataset.p10RequestId = uuid();
      return form.dataset.p10RequestId;
    }
  }
  function clearPendingRequestId(form) {
    try { sessionStorage.removeItem(pendingBookingKey); } catch (_) {}
    if (form) form.dataset.p10RequestId = '';
  }
  function installBookingForm() {
    const form = $('v22-booking-form');
    if (!form || form.dataset.p10CloudBound === '1') return;
    form.dataset.p10CloudBound = '1';
    const date = $('v22-book-date');
    if (date) { const today = adenDate(); date.min = today; date.max = new Date(Date.parse(today + 'T00:00:00.000Z') + 365 * 86400000).toISOString().slice(0, 10); }
    const phone = $('v22-book-phone');
    if (phone) { phone.maxLength = 9; phone.inputMode = 'numeric'; phone.pattern = '[0-9٠-٩۰-۹]{9}'; phone.placeholder = 'رقم الجوال اليمني - 9 أرقام'; }
    const honeypot = document.createElement('input');
    honeypot.type = 'text'; honeypot.name = 'website'; honeypot.id = 'p10-booking-website';
    honeypot.autocomplete = 'off'; honeypot.tabIndex = -1; honeypot.setAttribute('aria-hidden', 'true');
    honeypot.style.cssText = 'position:absolute!important;left:-10000px!important;width:1px!important;height:1px!important;opacity:0!important;pointer-events:none!important';
    form.appendChild(honeypot);
    form.dataset.p10RequestId = '';
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      event.stopImmediatePropagation();
      const submit = form.querySelector('button[type="submit"]');
      if (submit?.disabled) return;
      if (!navigator.onLine) { showFormMessage(form, 'يتطلب إرسال الحجز اتصالاً بالإنترنت حتى يصل إلى إدارة المطعم. لم نحذف بياناتك؛ حاول عند عودة الاتصال.', true); return; }
      const rawPhone = asciiDigits($('v22-book-phone')?.value || '').replace(/\D/g, '');
      const payload = {
        action: 'submit',
        request_id: '',
        name: String($('v22-book-name')?.value || '').trim(),
        phone: rawPhone,
        kind: String($('v22-book-kind')?.value || '').trim(),
        booking_date: String($('v22-book-date')?.value || '').trim(),
        guest_count: Number($('v22-book-count')?.value || 0),
        notes: String($('v22-book-notes')?.value || '').trim(),
        website: honeypot.value
      };
      if (payload.name.length < 2 || payload.phone.length !== 9 || !bookingKinds.includes(payload.kind) || !payload.booking_date || !Number.isInteger(payload.guest_count) || payload.guest_count < 1 || payload.guest_count > 1000) {
        showFormMessage(form, 'راجع الاسم ورقم الجوال اليمني (9 أرقام) ونوع المناسبة والتاريخ والعدد من 1 إلى 1000.', true);
        return;
      }
      if (payload.booking_date < adenDate()) { showFormMessage(form, 'لا يمكن اختيار تاريخ مضى.', true); return; }
      payload.request_id = await persistentRequestId(payload, form);
      if (!SB()?.functions?.invoke) { showFormMessage(form, 'خدمة الحجوزات السحابية غير متاحة الآن. حاول لاحقاً.', true); return; }
      if (submit) { submit.disabled = true; submit.textContent = 'جارٍ إرسال الحجز إلى السحابة…'; }
      showFormMessage(form, 'جارٍ إرسال طلب الحجز…');
      try {
        const { data, error } = await SB().functions.invoke('booking-api', { body: payload });
        if (error) throw error;
        if (!data?.success) throw new Error(data?.error || 'booking_submit_failed');
        if (data.ignored) {
          showFormMessage(form, 'تعذر التحقق من الطلب. راجع البيانات ثم أعد الإرسال.');
          return;
        }
        const ref = data.booking?.reference_code || 'تم الاستلام';
        const received = data.duplicate === true ? 'تم التحقق من طلب الحجز السابق دون إنشاء طلب مكرر.' : 'وصل طلبك إلى إدارة المتميز الأصيل بنجاح.';
        showFormMessage(form, `${received} رقم المتابعة: ${ref}. الحجز بانتظار تأكيد الإدارة، وسنتواصل معك على رقم الجوال.`);
        clearPendingRequestId(form);
        form.reset();
        if (date) date.min = adenDate();
        if (honeypot) honeypot.value = '';
      } catch (error) {
        const code = String(error?.message || error?.context?.error || '');
        const map = {
          invalid_phone: 'رقم الجوال غير صحيح؛ أدخل 9 أرقام يمنية.',
          invalid_name: 'اكتب الاسم بشكل صحيح.',
          invalid_booking_date: 'تاريخ الحجز غير صحيح.',
          booking_date_must_be_future_or_today: 'تاريخ المناسبة يجب أن يكون اليوم أو في المستقبل.',
          booking_date_too_far: 'لا يمكن الحجز لأكثر من سنة مقدماً.',
          booking_daily_limit_reached: 'وصلت إلى الحد اليومي لطلبات هذا الرقم. تواصل مع الإدارة عند الحاجة.',
          booking_submit_failed: 'تعذر حفظ الحجز في السحابة. أعد المحاولة بنفس النموذج.',
          booking_storage_unavailable: 'خدمة الحجوزات السحابية تحت التجهيز. لم يُحفظ الطلب محلياً.',
        };
        showFormMessage(form, map[code] || `تعذر إرسال الحجز: ${code || 'تحقق من الإنترنت ثم أعد المحاولة.'}`, true);
      } finally {
        if (submit) { submit.disabled = false; submit.textContent = 'احجز الآن'; }
      }
    }, true);
  }

  function ensureOwnerPanel() {
    const main = $('p7-admin-main');
    const root = $('tab-owner-dashboard');
    if (!main || !root) return;
    let panel = $('p10-bookings-panel');
    if (!panel) {
      panel = document.createElement('section');
      panel.id = 'p10-bookings-panel';
      panel.className = 'p9-workspace-panel';
      panel.dir = 'rtl';
      panel.innerHTML = `
        <header class="p9-workspace-panel-header"><h3>الحجوزات السحابية</h3><p>طلبات الأفراح والعزائم والمواليد والمناسبات، محفوظة مركزياً وتظهر هنا من جميع أجهزة الإدارة.</p></header>
        <div class="p9-workspace-panel-body">
          <div class="p10-booking-toolbar">
            <select id="p10-booking-filter" class="p2-field" aria-label="تصفية الحجوزات">
              <option value="all">كل الحجوزات</option><option value="pending">بانتظار المراجعة</option><option value="contacted">تم التواصل</option><option value="confirmed">مؤكد</option><option value="cancelled">ملغي</option><option value="completed">مكتمل</option>
            </select>
            <button type="button" class="p2-action" id="p10-booking-refresh">تحديث الحجوزات</button>
          </div>
          <p id="p10-bookings-status" class="p2-note" role="status" aria-live="polite">سجّل الدخول السحابي بحساب المالك مع التحقق الثنائي لعرض الحجوزات.</p>
          <div id="p10-bookings-list" class="p2-card-list"><p class="p2-note">لا توجد بيانات معروضة بعد.</p></div>
          <button type="button" class="p2-action secondary" id="p10-booking-more" hidden>تحميل حجوزات أقدم</button>
          <p class="p2-note">تغيير الحالة أو إضافة ملاحظة يُحفظان في السحابة مع سجل متابعة. الطلب الجديد لا يعني تأكيد الحجز النهائي.</p>
        </div>`;
      const style = document.createElement('style');
      style.id = 'p10-bookings-style';
      style.textContent = `
        #p10-bookings-panel .p10-booking-toolbar{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;margin-bottom:12px;align-items:center}
        #p10-bookings-panel .p10-booking-card{border:1px solid rgba(212,175,55,.35);background:rgba(8,16,28,.75);border-radius:14px;padding:13px;margin:10px 0;color:#f8fafc}
        #p10-bookings-panel .p10-booking-card h4{color:#f5d76e;font-weight:900;margin:0 0 7px}
        #p10-bookings-panel .p10-booking-meta{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px;color:#cbd5e1;font-size:12px;margin:8px 0}
        #p10-bookings-panel .p10-booking-note{white-space:pre-wrap;overflow-wrap:anywhere;color:#e2e8f0;font-size:12px;line-height:1.8;margin:7px 0}
        #p10-bookings-panel .p10-booking-actions{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;margin-top:9px}
        #p10-bookings-panel .p10-booking-actions textarea{grid-column:1/-1;min-height:60px}
        #p10-bookings-panel .p10-booking-actions button{white-space:nowrap}
        @media(max-width:520px){#p10-bookings-panel .p10-booking-toolbar,#p10-bookings-panel .p10-booking-actions{grid-template-columns:1fr}#p10-bookings-panel .p10-booking-meta{grid-template-columns:1fr 1fr}}
      `;
      document.head.appendChild(style);
      main.appendChild(panel);
      $('p10-booking-refresh')?.addEventListener('click', () => loadOwnerBookings(true));
      $('p10-booking-more')?.addEventListener('click', () => loadOwnerBookings(false, true));
      $('p10-booking-filter')?.addEventListener('change', (event) => { currentFilter = event.target.value; loadOwnerBookings(true); });
      $('p10-bookings-list')?.addEventListener('click', (event) => {
        const button = event.target.closest('[data-p10-save-booking]');
        if (button) updateOwnerBooking(button.dataset.p10SaveBooking, button);
      });
    }
    if (!cloudOwnerActive()) {
      panel.hidden = true;
      panel.setAttribute('aria-hidden', 'true');
      return;
    }
    if (panel.parentElement !== main) main.appendChild(panel);
    if (!panel.dataset.p10LoadedOnce) {
      panel.dataset.p10LoadedOnce = '1';
      loadOwnerBookings(true);
    }
  }

  function renderOwnerBookings(rows, append = false) {
    const host = $('p10-bookings-list');
    if (!host) return;
    if (!append && !rows.length) {
      host.innerHTML = '<p class="p2-note">لا توجد حجوزات تطابق التصفية الحالية.</p>';
      return;
    }
    const html = rows.map((row) => {
      const dateLabel = row.booking_date ? new Date(`${row.booking_date}T00:00:00+03:00`).toLocaleDateString('ar-YE', { timeZone: 'Asia/Aden' }) : '—';
      const createdLabel = row.created_at ? new Date(row.created_at).toLocaleString('ar-YE', { timeZone: 'Asia/Aden' }) : '—';
      const options = Object.entries(statuses).map(([value, label]) => `<option value="${value}" ${row.status === value ? 'selected' : ''}>${esc(label)}</option>`).join('');
      return `<article class="p10-booking-card" data-p10-booking-card="${esc(row.id)}">
        <h4>${esc(row.kind)} · ${esc(row.name)} <small style="color:#cbd5e1">(${esc(row.reference_code)})</small></h4>
        <div class="p10-booking-meta"><span>📅 المناسبة: ${esc(dateLabel)}</span><span>👥 العدد: ${Number(row.guest_count) || 0}</span><span>📞 الجوال: ${esc(row.phone)}</span><span>📥 وصل: ${esc(createdLabel)}</span></div>
        ${row.notes ? `<p class="p10-booking-note"><b>تفاصيل العميل:</b> ${esc(row.notes)}</p>` : ''}
        <div class="p10-booking-actions">
          <select class="p2-field" data-p10-status>${options}</select>
          <button type="button" class="p2-action" data-p10-save-booking="${esc(row.id)}">حفظ الحالة والملاحظة</button>
          <textarea class="p2-field" data-p10-owner-note maxlength="1000" placeholder="ملاحظة الإدارة / موعد التواصل / تفاصيل التأكيد">${esc(row.owner_note || '')}</textarea>
        </div>
        <small style="display:block;color:#cbd5e1;margin-top:8px">الحالة الحالية: ${esc(statuses[row.status] || row.status || '—')}</small>
      </article>`;
    }).join('');
    if (append) host.insertAdjacentHTML('beforeend', html); else host.innerHTML = html;
  }

  async function loadOwnerBookings(reset = true, loadMore = false) {
    if (!cloudOwnerActive()) { feedback('تتطلب الحجوزات جلسة المالك السحابية الموثقة مع AAL2 واتصال الإنترنت.', true); return false; }
    if (loadFlight) return loadFlight;
    if (reset) pageOffset = 0;
    const button = $('p10-booking-refresh');
    if (button) button.disabled = true;
    feedback('جارٍ تحميل الحجوزات من السحابة…');
    loadFlight = (async () => {
      try {
        const { data, error } = await SB().functions.invoke('booking-api', { body: { action: 'owner_list', status: currentFilter, limit: 50, offset: pageOffset } });
        if (error) throw error;
        if (!data?.success || !Array.isArray(data.bookings)) throw new Error(data?.error || 'booking_list_unavailable');
        cachedRows = reset ? data.bookings : cachedRows.concat(data.bookings);
        renderOwnerBookings(data.bookings, !reset);
        pageOffset += data.bookings.length;
        pageHasMore = data.has_more === true;
        const more = $('p10-booking-more'); if (more) more.hidden = !pageHasMore;
        feedback(`تم تحديث الحجوزات السحابية. المعروض الآن: ${cachedRows.length}.`);
        return true;
      } catch (error) {
        feedback('تعذر تحميل الحجوزات: ' + (error?.message || 'تحقق من صلاحية المالك والاتصال.'), true);
        return false;
      } finally {
        loadFlight = null;
        if (button) button.disabled = false;
      }
    })();
    const result = await loadFlight;
    return result;
  }

  async function updateOwnerBooking(id, button) {
    if (!cloudOwnerActive()) { feedback('يلزم دخول المالك السحابي والتحقق الثنائي.', true); return; }
    const card = button.closest('[data-p10-booking-card]');
    const status = card?.querySelector('[data-p10-status]')?.value;
    const ownerNote = card?.querySelector('[data-p10-owner-note]')?.value || '';
    if (!Object.prototype.hasOwnProperty.call(statuses, status)) { feedback('اختر حالة صحيحة للحجز.', true); return; }
    button.disabled = true;
    try {
      const { data, error } = await SB().functions.invoke('booking-api', { body: { action: 'owner_update', booking_id: id, status, owner_note: ownerNote } });
      if (error) throw error;
      if (!data?.success) throw new Error(data?.error || 'booking_update_failed');
      feedback(data.audit_saved === false ? 'حُفظت الحالة، لكن تعذر حفظ سجل التغيير. أبلغ مسؤول النظام.' : 'تم حفظ حالة الحجز وملاحظة الإدارة في السحابة.');
      await loadOwnerBookings(true);
    } catch (error) {
      button.disabled = false;
      feedback('تعذر تحديث الحجز: ' + (error?.message || 'تحقق من الاتصال.'), true);
    }
  }

  function observe() {
    installBookingForm();
    ensureOwnerPanel();
    if (!ownerObserver && document.body) {
      ownerObserver = new MutationObserver(() => {
        installBookingForm();
        ensureOwnerPanel();
      });
      ownerObserver.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', observe, { once: true });
  else observe();
  window.addEventListener('online', () => { installBookingForm(); if (cloudOwnerActive()) loadOwnerBookings(true); });
  window.addEventListener('v45-owner-login', () => { ensureOwnerPanel(); loadOwnerBookings(true); });
  window.addEventListener('v45-owner-logout', () => { const panel = $('p10-bookings-panel'); if (panel) panel.hidden = true; });
  window.v10RefreshCloudBookings = () => loadOwnerBookings(true);
})();
