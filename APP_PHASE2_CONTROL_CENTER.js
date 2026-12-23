/* Al-Mutamayiz Al-Aseel — Phase 2 cloud control center, P10 schedule integration (Release 55.0.0)
 * Public client only. No service_role key or Firebase private key is shipped here.
 */
(function () {
  'use strict';
  if (window.__ASEEL_PHASE2_CONTROL_CENTER__) return;
  window.__ASEEL_PHASE2_CONTROL_CENTER__ = true;

  const SB = () => window.supabaseClientV45 || window.supabaseClient || null;
  const $ = (id) => document.getElementById(id);
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const uidKey = () => (window.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2,10)}`);
  const flags = {
    customer_avatars: {label:'صور الملف الشخصي', desc:'السماح برفع صورة شخصية إلى التخزين السحابي.'},
    payment_receipts: {label:'إيصالات التحويل', desc:'السماح للعميل بإرفاق إيصال خاص بطلبه.'},
    menu_image_uploads: {label:'صور الأصناف', desc:'السماح للإدارة برفع وتحديث صور المنيو.'},
    external_notifications: {label:'الإشعارات الخارجية', desc:'السماح بإرسال حملات FCM للأجهزة المسجلة.'},
    customer_reviews: {label:'آراء العملاء', desc:'السماح باستقبال الآراء وإظهار المعتمدة فقط.'},
    camera_feature: {label:'ميزة الكاميرا', desc:'إظهار خيار الكاميرا. إذن النظام يطلب عند الضغط فقط.'},
    notifications_feature: {label:'ميزة إشعارات الجهاز', desc:'إظهار خيار الإشعارات. لا يمنح إذن Android أو المتصفح تلقائياً.'},
    wallet_payments: {label:'المحافظ الإلكترونية', desc:'إظهار الدفع عبر المحافظ المسجلة.'},
    cash_payments: {label:'الدفع النقدي', desc:'إظهار خيار كاش عند التوصيل.'},
    other_payments: {label:'طرق دفع أخرى', desc:'إظهار خيار وسيلة دفع أخرى.'}
  };
  let featureRows = { customer_reviews: false };
  let featureBusy = false;
  let reviewBusy = false;
  let selectedMenuImage = null;
  let selectedNoticeImage = null;
  let selectedReceiptFile = null;
  let selectedPaymentValue = '';
  let ownerPanelInstalled = false;
  let wrappedSettings = false;
  let wrappedReviews = false;
  let wrappedCheckout = false;
  let wrappedWallet = false;
  let receiptQueueDbPromise = null;
  let permissionVisibilityWrapped = false;
  let receiptAuthWatcherRegistered = false;
  let schedulerSchemaReady = false;
  const receiptQueueOps = new Map();
  const receiptQueueSaveOps = new Map();

  function isOwner() {
    try { return window.v45IsCloudOwner?.() === true && window.v21OwnerIsVerified?.() === true && navigator.onLine; }
    catch (_) { return false; }
  }
  async function sessionUser() {
    const sb = SB();
    if (!sb?.auth?.getSession) throw new Error('جلسة Supabase غير جاهزة.');
    const { data, error } = await sb.auth.getSession();
    if (error || !data?.session?.user) throw new Error('سجّل الدخول بالحساب قبل استخدام هذه الخدمة.');
    return data.session.user;
  }
  function msg(text, bad = false) {
    const status = $('p2-status');
    if (status) { status.textContent = String(text || ''); status.style.color = bad ? '#fca5a5' : '#86efac'; }
    try { window.toastV46?.(text); } catch (_) {}
  }
  function fileExt(file) {
    const m = String(file?.type || '').toLowerCase();
    return m === 'image/png' ? 'png' : m === 'image/webp' ? 'webp' : m === 'application/pdf' ? 'pdf' : 'jpg';
  }
  function validateImage(file, max = 5 * 1024 * 1024) {
    if (!file) throw new Error('اختر ملفاً أولاً.');
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error('الصيغ المسموحة: JPG أو PNG أو WEBP.');
    if (file.size > max) throw new Error(`حجم الصورة أكبر من الحد المسموح (${Math.round(max/1024/1024)} ميجابايت).`);
  }
  function validateReceipt(file) {
    if (!file) throw new Error('اختر صورة أو PDF للإيصال.');
    if (!/^image\/(jpeg|png|webp)$/.test(file.type) && file.type !== 'application/pdf') throw new Error('صيغة الإيصال غير مدعومة.');
    if (file.size < 1 || file.size > 5 * 1024 * 1024) throw new Error('حجم الإيصال يجب ألا يتجاوز 5 ميجابايت.');
  }
  async function readFeatureFlags() {
    const sb = SB();
    if (!sb) throw new Error('Supabase غير متاح.');
    const { data, error } = await sb.from('app_feature_flags').select('key,enabled,updated_at').order('key');
    if (error) throw error;
    featureRows = {};
    (data || []).forEach(row => { featureRows[row.key] = row.enabled === true; });
    Object.keys(flags).forEach(key => { if (!(key in featureRows)) featureRows[key] = true; });
    return featureRows;
  }
  function featureEnabled(key) { return featureRows[key] !== false; }
  function applyPaymentFeatureVisibility() {
    const label = [...document.querySelectorAll('#tab-cart label')].find(x => /اختر طريقة الدفع/.test(x.textContent || ''));
    const list = label?.nextElementSibling;
    if (!list) return;
    [...list.querySelectorAll('button')].forEach(btn => {
      const text = String(btn.textContent || '').trim();
      const cash = /كاش|نقد/i.test(text);
      const other = text === 'غيرها';
      btn.hidden = cash ? !featureEnabled('cash_payments') : other ? !featureEnabled('other_payments') : !featureEnabled('wallet_payments');
    });
    const receiptCash=/كاش|نقد/i.test(String(selectedPaymentValue||''));
    if ($('p2-receipt-wrap')) $('p2-receipt-wrap').hidden = !featureEnabled('payment_receipts') || receiptCash;
    if ($('p2-receipt-file')) $('p2-receipt-file').disabled = !featureEnabled('payment_receipts') || $('p2-receipt-file').dataset.p2AuthReady !== '1';
  }
  window.isAseelFeatureEnabled = featureEnabled;
  window.ASEEL_FEATURE_FLAGS = featureRows;
  async function refreshPublicFeatureFlags() {
    try {
      await readFeatureFlags();
      window.ASEEL_FEATURE_FLAGS = { ...featureRows };
      applyPaymentFeatureVisibility();
      applyPermissionFeatureVisibility();
      await renderCloudPublicReviews();
    } catch (e) { console.warn('Phase 2 feature flags could not be loaded:', e.message); }
  }
  async function saveFeatureFlag(key, enabled) {
    if (!isOwner()) throw new Error('تعديل الإعدادات العامة يتطلب جلسة المالك السحابية الموثقة.');
    if (!(key in flags)) throw new Error('إعداد غير معروف.');
    const { data, error } = await SB().rpc('owner_set_app_feature_flag_v1', { p_key:key, p_enabled:!!enabled });
    if (error) throw error;
    if (data?.success !== true || data?.key !== key || data?.enabled !== !!enabled) throw new Error('لم يؤكد الخادم حفظ الإعداد.');
    await readFeatureFlags();
    window.ASEEL_FEATURE_FLAGS = { ...featureRows };
    applyPaymentFeatureVisibility();
    applyPermissionFeatureVisibility();
    return true;
  }
  async function uploadObject(bucket, path, file, contentType) {
    const sb = SB();
    const { error } = await sb.storage.from(bucket).upload(path, file, { cacheControl: '3600', upsert: true, contentType: contentType || file.type });
    if (error) throw error;
    return path;
  }
  function publicUrl(bucket, path) {
    const result = SB().storage.from(bucket).getPublicUrl(path);
    return result?.data?.publicUrl || '';
  }

  function renderFeatureRows() {
    const hosts = [...document.querySelectorAll('[data-p2-feature-list]')];
    if (!hosts.length) return;
    const html = Object.entries(flags).map(([key, meta]) => {
      const on = featureEnabled(key);
      return `<label class="p2-toggle-row"><span><b>${esc(meta.label)}</b><small>${esc(meta.desc)}</small><em data-p2-state="${key}">${on ? 'مفعّل ✓' : 'متوقف —'}</em></span><input type="checkbox" data-p2-feature="${key}" ${on ? 'checked' : ''} aria-label="${esc(meta.label)}"></label>`;
    }).join('');
    hosts.forEach(host => { host.innerHTML = html; });
  }
  async function renderFeatureSettings() {
    const body = $('v45-settings-body');
    if (!body) return;
    const existingSection=$('p2-general-settings'), navButton=document.querySelector('[data-p2-settings-jump]');
    if (!isOwner()) { if(existingSection)existingSection.hidden=true; if(navButton)navButton.hidden=true; return; }
    if(existingSection){existingSection.hidden=false;try{await readFeatureFlags();renderFeatureRows();}catch(e){const host=existingSection.querySelector('[data-p2-feature-list]');if(host)host.textContent='تعذر تحديث الإعدادات السحابية: '+e.message;}return;}
    if(navButton)navButton.hidden=false;
    const section = document.createElement('section');
    section.id = 'p2-general-settings';
    section.className = 'v46-settings-section';
    section.innerHTML = `<h3>مركز التحكم العام</h3><p class="p2-note">هذه المفاتيح تتحكم في إتاحة الميزات داخل التطبيق لجميع الأجهزة. تشغيل الميزة لا يمنح إذن نظام الهاتف؛ إذن الكاميرا والإشعارات يطلبه المستخدم بنفسه عند الضغط.</p><div data-p2-feature-list class="p2-feature-list"><p>جارٍ تحميل الإعدادات السحابية…</p></div><p id="p2-feature-status" class="p2-note" role="status" aria-live="polite"></p>`;
    body.appendChild(section);
    const nav = $('v46-settings-nav');
    if (nav && !nav.querySelector('[data-p2-settings-jump]')) {
      const b = document.createElement('button'); b.type='button'; b.className='v46-settings-tab'; b.dataset.p2SettingsJump='1'; b.textContent='التحكم العام';
      b.onclick = () => section.scrollIntoView({behavior:'smooth',block:'start'});
      nav.appendChild(b);
    }
    try { await readFeatureFlags(); renderFeatureRows(); }
    catch (e) { const host=section.querySelector('[data-p2-feature-list]'); if(host)host.textContent='تعذر تحميل الإعدادات السحابية: '+e.message; }
    section.addEventListener('change', async e => {
      const input = e.target.closest('[data-p2-feature]'); if (!input) return;
      const key = input.dataset.p2Feature, prior = featureEnabled(key), desired = !!input.checked;
      input.disabled = true;
      const status = $('p2-feature-status'); if(status)status.textContent='جارٍ حفظ التغيير في السحابة…';
      try { await saveFeatureFlag(key, desired); renderFeatureRows(); if(status)status.textContent='تم حفظ الإعداد والتحقق من قيمته السحابية.'; }
      catch (err) { input.checked = prior; if(status)status.textContent='لم يتم الحفظ: '+err.message; if(status)status.style.color='#fca5a5'; }
      finally { input.disabled = false; }
    });
  }
  function installSettingsHook() {
    if (wrappedSettings || typeof window.renderSettings !== 'function') return;
    const old = window.renderSettings;
    window.renderSettings = function () { const result = old.apply(this, arguments); setTimeout(renderFeatureSettings, 0); return result; };
    wrappedSettings = true;
  }

  function ensureOwnerPanel() {
    const host = $('tab-owner-dashboard');
    let root = $('p2-owner-control-center');
    if (!host) return;
    if (!isOwner()) { if(root)root.hidden=true; return; }
    if (!root) {
      root = document.createElement('section'); root.id='p2-owner-control-center'; root.dir='rtl';
      root.innerHTML = `<details open class="p2-owner-shell"><summary>مركز الإدارة — إعدادات ووسائط وآراء</summary><div class="p2-owner-body">
        <p id="p2-status" class="p2-note" role="status" aria-live="polite">مركز التحكم السحابي. احفظ كل تغيير وتحقق من نتيجته.</p>
        <div class="p2-owner-tabs"><button type="button" data-p2-tab="features">الإعدادات العامة</button><button type="button" data-p2-tab="media">صور المنيو والملف</button><button type="button" data-p2-tab="notices">الإشعارات الخارجية</button><button type="button" data-p2-tab="receipts">إيصالات التحويل</button><button type="button" data-p2-tab="reviews">آراء العملاء</button></div>
        <section data-p2-pane="features"><h4>مفاتيح الميزات العامة</h4><p class="p2-note">مفاتيح التشغيل والإيقاف تُدار من شاشة «الإعدادات العامة» الموحدة حتى لا تظهر نسخ متعارضة من نفس الخيار.</p><button id="p2-open-general-settings" type="button" class="p2-action">فتح الإعدادات العامة</button></section>
        <section data-p2-pane="media" hidden><h4>إدارة صور الأصناف</h4><label>الصنف<select id="p2-menu-item" class="p2-field"><option value="">جارٍ تحميل الأصناف…</option></select></label><input id="p2-menu-image-file" type="file" accept="image/jpeg,image/png,image/webp" class="p2-field"><img id="p2-menu-preview" alt="معاينة صورة الصنف" hidden class="p2-preview"><button id="p2-menu-image-save" type="button" class="p2-action">رفع الصورة وحفظها للصنف</button><hr><h4>رفع صورة الملف الشخصي</h4><p class="p2-note">يمكنك فتح إعدادات الحساب واختيار الصورة. تُحفظ في Storage وتُربط بالحساب بدلاً من حفظها كصورة Base64 محلية.</p><button id="p2-open-profile" type="button" class="p2-action secondary">فتح إعدادات الحساب</button></section>
        <section data-p2-pane="notices" hidden><h4>إرسال إشعار خارجي إلى الأجهزة المسجلة</h4><label>عنوان الإشعار<input id="p2-notice-title" maxlength="80" class="p2-field" placeholder="عنوان قصير وواضح"></label><label>نص الإشعار<textarea id="p2-notice-message" maxlength="240" rows="3" class="p2-field" placeholder="اكتب محتوى الإشعار"></textarea></label><label>الفئة المستهدفة<select id="p2-notice-target" class="p2-field"><option value="all">جميع الأجهزة المسجلة</option><option value="customers">العملاء المسجلون</option><option value="recent_7_days">عملاء طلبوا خلال آخر 7 أيام</option></select></label><label>موعد الإرسال بتوقيت صنعاء/عدن (اتركه فارغًا للمسودة أو الإرسال الفوري)<input id="p2-notice-schedule-at" type="datetime-local" class="p2-field"></label><p class="p2-note">تُفسَّر المواعيد بتوقيت صنعاء/عدن (UTC+03:00) وتُنفّذ سحابياً حتى لو أُغلق التطبيق.</p><label>صورة اختيارية<input id="p2-notice-image-file" type="file" accept="image/jpeg,image/png,image/webp" class="p2-field"></label><img id="p2-notice-preview" alt="معاينة صورة الإشعار" hidden class="p2-preview"><div class="p2-row"><button id="p2-notice-save" type="button" class="p2-action">حفظ مسودة الإشعار</button><button id="p2-notice-schedule" type="button" class="p2-action">حفظ وجدولة الإرسال</button></div><button id="p2-notice-refresh" type="button" class="p2-action secondary">تحديث المسودات</button><div id="p2-notice-list" class="p2-card-list"></div></section>
        <section data-p2-pane="receipts" hidden><h4>إيصالات التحويل المرفوعة</h4><p class="p2-note">الإيصالات في مخزن خاص؛ لا تظهر للزوار. افتح معاينة مؤقتة عند الحاجة، ثم اعتمد أو ارفض.</p><button id="p2-receipts-refresh" type="button" class="p2-action secondary">تحديث الإيصالات</button><div id="p2-receipt-list" class="p2-card-list"></div></section>
        <section data-p2-pane="reviews" hidden><h4>مراجعة آراء العملاء واعتمادها</h4><p class="p2-note">لا يظهر للناس إلا الرأي الذي تعتمده الإدارة. ارفض السبّ والشتم والتهديد والإساءة وكشف أرقام الهواتف أو البيانات الخاصة، ولا تعتمد إلا رأياً لائقاً ومفيداً. الهاتف لا يُنشر ضمن بطاقة الرأي.</p><button id="p2-reviews-refresh" type="button" class="p2-action secondary">تحديث الآراء</button><div id="p2-review-list" class="p2-card-list"></div></section>
      </div></details>`;
      host.appendChild(root);
    }
    root.hidden=false;
    if (ownerPanelInstalled) { refreshOwnerPanel(); return; }
    ownerPanelInstalled = true;
    root.querySelectorAll('[data-p2-tab]').forEach(btn => btn.addEventListener('click', () => {
      root.querySelectorAll('[data-p2-pane]').forEach(p => p.hidden = p.dataset.p2Pane !== btn.dataset.p2Tab);
      root.querySelectorAll('[data-p2-tab]').forEach(b => b.classList.toggle('active', b===btn));
    }));
    root.querySelector('[data-p2-tab="features"]')?.classList.add('active');
    root.addEventListener('change', e => {
      if (e.target.id === 'p2-menu-image-file') previewFile(e.target.files?.[0], $('p2-menu-preview'));
      if (e.target.id === 'p2-notice-image-file') previewFile(e.target.files?.[0], $('p2-notice-preview'));
    });
    $('p2-menu-image-save')?.addEventListener('click', saveMenuImage);
    $('p2-notice-save')?.addEventListener('click', () => saveNoticeDraft(false));
    $('p2-notice-schedule')?.addEventListener('click', () => saveNoticeDraft(true));
    $('p2-notice-refresh')?.addEventListener('click', loadNoticeDrafts);
    $('p2-receipts-refresh')?.addEventListener('click', loadReceipts);
    $('p2-reviews-refresh')?.addEventListener('click', loadOwnerReviews);
    $('p2-open-profile')?.addEventListener('click', () => { window.openSettings?.(); setTimeout(()=>$('v45-settings-profile')?.scrollIntoView({behavior:'smooth'}),100); });
    $('p2-open-general-settings')?.addEventListener('click', () => { window.openSettings?.(); setTimeout(()=>$('p2-general-settings')?.scrollIntoView({behavior:'smooth'}),180); });
    refreshOwnerPanel();
  }
  function previewFile(file, img) {
    if (!img) return;
    if (!file) { img.hidden=true; img.removeAttribute('src'); return; }
    const url=URL.createObjectURL(file); img.src=url; img.hidden=false;
  }
  async function refreshOwnerPanel() {
    if (!isOwner()) return;
    try { await readFeatureFlags(); renderFeatureRows(); } catch (e) { msg('تعذر تحميل مفاتيح التحكم: '+e.message,true); }
    loadMenuItems().catch(e=>msg('تعذر تحميل الأصناف: '+e.message,true));
    loadNoticeDrafts().catch(e=>msg('تعذر تحميل الإشعارات: '+e.message,true));
    loadReceipts().catch(e=>msg('تعذر تحميل الإيصالات: '+e.message,true));
    loadOwnerReviews().catch(e=>msg('تعذر تحميل الآراء: '+e.message,true));
  }
  async function loadMenuItems() {
    const select=$('p2-menu-item'); if(!select) return;
    const {data,error}=await SB().from('menu_items').select('id,name,category,price,image,available').order('category').order('name');
    if(error)throw error;
    select.innerHTML='<option value="">اختر الصنف</option>'+(data||[]).map(x=>`<option value="${esc(x.id)}">${esc(x.name)} — ${esc(x.price)} ريال${x.available===false?' (متوقف)':''}</option>`).join('');
    select.onchange=()=>{const row=(data||[]).find(x=>String(x.id)===select.value);const preview=$('p2-menu-preview');if(preview&&row?.image){preview.src=row.image;preview.hidden=false;}else if(preview){preview.hidden=true;preview.removeAttribute('src');}};
  }
  async function saveMenuImage() {
    try {
      if(!isOwner())throw new Error('يتطلب هذا الإجراء دخول المالك الموثق.');
      if(!featureEnabled('menu_image_uploads'))throw new Error('رفع صور الأصناف متوقف من الإعدادات العامة.');
      const itemId=Number($('p2-menu-item')?.value),file=$('p2-menu-image-file')?.files?.[0];
      if(!Number.isSafeInteger(itemId)||itemId<1)throw new Error('اختر الصنف أولاً.');
      validateImage(file,10*1024*1024);
      msg('جارٍ رفع الصورة إلى Storage…');
      const path=`menu/${itemId}/${uidKey()}.${fileExt(file)}`;
      await uploadObject('menu-images',path,file);
      const url=publicUrl('menu-images',path);
      const {error}=await SB().from('menu_items').update({image:url}).eq('id',itemId);
      if(error){await SB().storage.from('menu-images').remove([path]).catch(()=>{});throw error;}
      $('p2-menu-preview').src=url;$('p2-menu-preview').hidden=false;
      if($('p2-menu-image-file'))$('p2-menu-image-file').value='';
      await window.v24RefreshMenuRowsFromRealtime?.('phase2-owner-image',itemId);
      window.renderMenu?.();window.renderHomeItems?.();
      msg('تم حفظ صورة الصنف في السحابة وتحديث المنيو.');
    } catch(e){msg('تعذر رفع صورة الصنف: '+e.message,true);}
  }
  function parseAdenDateTime(raw) {
    const value = String(raw || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)) return null;
    const parsed = new Date(`${value}:00+03:00`);
    if (!Number.isFinite(parsed.getTime())) return null;
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Aden', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
    }).formatToParts(parsed);
    const get = (type) => parts.find(part => part.type === type)?.value || '';
    const roundTrip = `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}`;
    return roundTrip === value ? parsed : null;
  }
  async function saveNoticeDraft(schedule = false) {
    const saveButton = $('p2-notice-save'), scheduleButton = $('p2-notice-schedule');
    try {
      if(!isOwner())throw new Error('يتطلب هذا الإجراء دخول المالك الموثق.');
      if(schedule && !schedulerSchemaReady)throw new Error('جدولة الإشعارات لم تُفعّل في قاعدة البيانات بعد. يمكن حفظ مسودة أو الإرسال الفوري.');
      if(!featureEnabled('external_notifications'))throw new Error('الإشعارات الخارجية متوقفة من الإعدادات العامة.');
      const title=String($('p2-notice-title')?.value||'').trim(), message=String($('p2-notice-message')?.value||'').trim(), target=$('p2-notice-target')?.value||'all';
      if(title.length<3||title.length>80||message.length<3||message.length>240)throw new Error('اكتب عنواناً (3–80 حرفاً) ورسالة (3–240 حرفاً).');
      let scheduledAt=null;
      if(schedule){
        const raw=String($('p2-notice-schedule-at')?.value||'').trim();
        if(!raw)throw new Error('حدد تاريخ ووقت الإرسال أولاً.');
        const parsed=parseAdenDateTime(raw);
        if(!parsed||parsed.getTime()<Date.now()+120000)throw new Error('اختر موعداً صحيحاً بتوقيت صنعاء/عدن بعد الوقت الحالي بدقيقتين على الأقل.');
        if(parsed.getTime()>Date.now()+90*86400000)throw new Error('لا يمكن جدولة حملة لأكثر من 90 يوماً مقدماً.');
        scheduledAt=parsed.toISOString();
      }
      if(saveButton)saveButton.disabled=true;if(scheduleButton)scheduleButton.disabled=true;
      let imageUrl=null;const file=$('p2-notice-image-file')?.files?.[0];
      if(file){validateImage(file);const path=`campaigns/${Date.now()}-${uidKey()}.${fileExt(file)}`;await uploadObject('notifications',path,file);imageUrl=publicUrl('notifications',path);}
      const {data,error}=await SB().from('external_notifications').insert({title,message,image_url:imageUrl,target,status:'draft',sent_count:0}).select('id').single();
      if(error)throw error;
      if(schedule){
        const changed=await SB().from('external_notifications').update({status:'scheduled',scheduled_at:scheduledAt,dispatch_attempts:0,dispatch_started_at:null,dispatch_last_error:null}).eq('id',data.id).eq('status','draft').select('id').maybeSingle();
        if(changed.error||!changed.data)throw new Error('حُفظت المسودة، لكن لم يتأكد حفظ موعد الإرسال. افتح القائمة وجدولها مجدداً.');
      }
      $('p2-notice-title').value='';$('p2-notice-message').value='';$('p2-notice-image-file').value='';$('p2-notice-preview').hidden=true;
      if($('p2-notice-schedule-at'))$('p2-notice-schedule-at').value='';
      msg(schedule?'تم حفظ الحملة وجدولتها في السحابة. سيُرسلها النظام في الموعد المحدد دون إبقاء التطبيق مفتوحاً.':'تم حفظ مسودة الإشعار. لم يتم الإرسال بعد.');
      await loadNoticeDrafts();
    }catch(e){msg('تعذر '+(schedule?'جدولة الإشعار: ':'حفظ الإشعار: ')+e.message,true);}
    finally{if(saveButton)saveButton.disabled=false;if(scheduleButton)scheduleButton.disabled=!schedulerSchemaReady;}
  }
  async function loadNoticeDrafts() {
    const host=$('p2-notice-list');if(!host||!isOwner())return;
    const scheduleButton=$('p2-notice-schedule');
    const baseSelect='id,title,message,image_url,target,status,sent_count,created_at,sent_at';
    let result=await SB().from('external_notifications').select(baseSelect+',scheduled_at,dispatch_last_error,dispatch_attempts').order('created_at',{ascending:false}).limit(40);
    const missingScheduleColumns=!!result.error && (/42703|PGRST204/.test(String(result.error.code||'')) || /scheduled_at|dispatch_last_error|dispatch_attempts|column .* does not exist/i.test(String(result.error.message||'')));
    if(missingScheduleColumns){
      schedulerSchemaReady=false;
      if(scheduleButton){scheduleButton.disabled=true;scheduleButton.title='تحتاج إلى تطبيق ترحيل P10 الخاص بجدولة الإشعارات.';}
      result=await SB().from('external_notifications').select(baseSelect).order('created_at',{ascending:false}).limit(40);
    }else if(!result.error){
      schedulerSchemaReady=true;
      if(scheduleButton){scheduleButton.disabled=false;scheduleButton.title='حفظ الحملة وجدولة الإرسال السحابي';}
    }
    if(result.error)throw result.error;
    const data=result.data||[];
    const statusLabel={draft:'مسودة',scheduled:'مجدول',sending:'جارٍ الإرسال',sent:'تم الإرسال',failed:'فشل الإرسال',cancelled:'ملغي'};
    const schemaWarning=!schedulerSchemaReady?'<p class="p2-note" style="color:#fbbf24">الجدولة السحابية غير مفعّلة بعد. يمكنك حفظ المسودات والإرسال الفوري؛ فعّل ترحيل P10 أولاً لإظهار الجدولة.</p>':'';
    host.innerHTML=data.length?schemaWarning+data.map(n=>{
      const status=String(n.status||'draft');
      const when=n.scheduled_at?`<p class="p2-note">موعد الإرسال: ${esc(new Date(n.scheduled_at).toLocaleString('ar-YE',{timeZone:'Asia/Aden'}))}</p>`:'';
      const issue=n.dispatch_last_error?`<p class="p2-note" style="color:#fca5a5">ملاحظة الإرسال: ${esc(n.dispatch_last_error)}</p>`:'';
      const sendButton=(status==='draft'||status==='failed')?`<button type="button" class="p2-action" data-p2-send-notice="${esc(n.id)}">إرسال الآن</button>`:'';
      const cancelButton=status==='scheduled'?`<button type="button" class="p2-action danger" data-p2-cancel-scheduled="${esc(n.id)}">إلغاء الجدولة</button>`:'';
      const disabled=status==='sending'?'<p class="p2-note">يجري إرسال الحملة الآن؛ لا تضغط إرسالاً آخر.</p>':status==='sent'?'<p class="p2-note">اكتمل إرسال الحملة.</p>':status==='cancelled'?'<p class="p2-note">أُلغيت هذه الجدولة.</p>':'';
      return `<article class="p2-card"><b>${esc(n.title)}</b><p>${esc(n.message)}</p><small>الحالة: ${esc(statusLabel[status]||status)} · المستلمون: ${Number(n.sent_count)||0} · الجمهور: ${esc(n.target||'all')}</small>${when}${n.image_url?`<img src="${esc(n.image_url)}" alt="صورة الإشعار" class="p2-preview">`:''}${issue}<div class="p2-row">${sendButton}${cancelButton}</div>${disabled}</article>`;
    }).join(''):(schemaWarning+'<p class="p2-note">لا توجد إشعارات محفوظة.</p>');
    host.querySelectorAll('[data-p2-send-notice]').forEach(btn=>btn.addEventListener('click',()=>sendNotice(btn.dataset.p2SendNotice,btn)));
    host.querySelectorAll('[data-p2-cancel-scheduled]').forEach(btn=>btn.addEventListener('click',()=>cancelScheduledNotice(btn.dataset.p2CancelScheduled,btn)));
  }
  async function cancelScheduledNotice(id,button) {
    if(!isOwner()||!confirm('هل تريد إلغاء موعد هذه الحملة؟ ستبقى المسودة وسجلها محفوظين.'))return;
    button.disabled=true;
    try{
      const {data,error}=await SB().from('external_notifications').update({status:'cancelled'}).eq('id',id).eq('status','scheduled').select('id').maybeSingle();
      if(error)throw error;
      if(!data)throw new Error('لم تعد الحملة في حالة مجدولة؛ حدّث القائمة.');
      msg('تم إلغاء الجدولة مع الاحتفاظ بالحملة.');await loadNoticeDrafts();
    }catch(e){button.disabled=false;msg('تعذر إلغاء الجدولة: '+e.message,true);}
  }
  async function sendNotice(id,button) {
    if(!isOwner()||!confirm('هل تريد إرسال هذا الإشعار الآن إلى الجمهور المحدد؟'))return;
    button.disabled=true;msg('جارٍ إرسال الإشعار عبر Firebase Cloud Messaging…');
    try {
      const {data,error}=await SB().functions.invoke('fcm-notifications',{body:{action:'send_campaign',notification_id:id}});
      if(error)throw error;
      if(!data?.success)throw new Error(data?.error||'لم يؤكد الخادم نجاح الإرسال.');
      msg(`نتيجة الإرسال: وصل ${Number(data.sent)||0}، فشل ${Number(data.failed)||0}، أزيلت رموز منتهية ${Number(data.removed)||0}.`);
      await loadNoticeDrafts();
    }catch(e){button.disabled=false;msg('تعذر إرسال الإشعار: '+(e.message||'خطأ غير معروف'),true);}
  }
  async function loadReceipts() {
    const host=$('p2-receipt-list');if(!host||!isOwner())return;
    const {data,error}=await SB().from('payment_receipts').select('id,order_id,user_id,object_path,mime_type,size_bytes,status,created_at').order('created_at',{ascending:false}).limit(60);
    if(error)throw error;
    host.innerHTML=(data||[]).length?(data||[]).map(r=>`<article class="p2-card"><b>طلب: ${esc(r.order_id)}</b><small>الحالة: ${esc(r.status)} · الحجم: ${Math.ceil((Number(r.size_bytes)||0)/1024)} KB · ${new Date(r.created_at).toLocaleString('ar-YE',{timeZone:'Asia/Aden'})}</small><div class="p2-row"><button type="button" class="p2-action secondary" data-p2-receipt-open="${esc(r.id)}">معاينة مؤقتة</button><button type="button" class="p2-action" data-p2-receipt-status="accepted" data-id="${esc(r.id)}">اعتماد</button><button type="button" class="p2-action danger" data-p2-receipt-status="rejected" data-id="${esc(r.id)}">رفض</button></div></article>`).join(''):'<p class="p2-note">لا توجد إيصالات تحويل حالياً.</p>';
    host.querySelectorAll('[data-p2-receipt-open]').forEach(b=>b.addEventListener('click',()=>openReceipt(b.dataset.p2ReceiptOpen,data)));
    host.querySelectorAll('[data-p2-receipt-status]').forEach(b=>b.addEventListener('click',()=>setReceiptStatus(b.dataset.id,b.dataset.p2ReceiptStatus)));
  }
  async function openReceipt(id,rows) {
    try {const row=(rows||[]).find(x=>String(x.id)===String(id));if(!row)throw new Error('لم نعثر على الإيصال.');const {data,error}=await SB().storage.from('payment-receipts').createSignedUrl(row.object_path,300);if(error)throw error;window.open(data.signedUrl,'_blank','noopener,noreferrer');}
    catch(e){msg('تعذرت معاينة الإيصال: '+e.message,true);}
  }
  async function setReceiptStatus(id,status) {
    if(!isOwner())return;
    try {const user=await sessionUser();const {error}=await SB().from('payment_receipts').update({status,reviewed_at:new Date().toISOString(),reviewed_by:user.id}).eq('id',id);if(error)throw error;msg(status==='accepted'?'تم اعتماد الإيصال.':'تم رفض الإيصال.');await loadReceipts();}
    catch(e){msg('تعذر تحديث حالة الإيصال: '+e.message,true);}
  }
  async function bulkSetReviewStatus(status, onlyArchived = false) {
    if (!isOwner()) return false;
    const host = $('p2-review-list');
    const selected = [...(host?.querySelectorAll('[data-p2-review-select]:checked') || [])];
    const ids = selected
      .filter(input => !onlyArchived || input.dataset.status === 'archived')
      .map(input => String(input.value || input.dataset.id || '').trim())
      .filter(Boolean);
    if (!ids.length) { msg(onlyArchived ? 'حدد رأياً مؤرشفاً واحداً على الأقل.' : 'حدد رأياً واحداً على الأقل.', true); return false; }
    const label = status === 'archived' ? 'أرشفة' : 'إعادة إلى قائمة المراجعة';
    if (!confirm(`سيتم ${label} ${ids.length} من الآراء المحددة. لن تُحذف الآراء. متابعة؟`)) return false;
    try {
      const user = await sessionUser();
      const payload = {
        status,
        moderated_at: new Date().toISOString(),
        moderated_by: user.id,
        published_at: status === 'approved' ? new Date().toISOString() : null
      };
      const { data, error } = await SB().from('reviews').update(payload).in('id', ids).select('id');
      if (error) throw error;
      const changed = Array.isArray(data) ? data.length : 0;
      msg(`تم تحديث ${changed} رأياً. لم يُحذف أي سجل.`);
      await loadOwnerReviews();
      await renderCloudPublicReviews();
      return changed === ids.length;
    } catch (e) {
      msg('تعذرت العملية الجماعية: ' + (e?.message || 'خطأ غير معروف'), true);
      return false;
    }
  }

  async function loadOwnerReviews() {
    const host=$('p2-review-list');if(!host||!isOwner()||reviewBusy)return;
    reviewBusy=true;
    try {
      const {data,error}=await SB().from('reviews').select('id,user_id,user_name,rating,comment,status,created_at,published_at').order('created_at',{ascending:false}).limit(100);
      if(error)throw error;
      const rows = data || [];
      const toolbar = `<div class="p2-card" style="display:flex;gap:7px;flex-wrap:wrap;align-items:center"><b style="width:100%">تحديد الآراء وإدارتها</b><button type="button" class="p2-action secondary" data-p2-review-select-all>تحديد الكل</button><button type="button" class="p2-action secondary" data-p2-review-clear>إلغاء التحديد</button><button type="button" class="p2-action danger" data-p2-review-bulk-archive>أرشفة المحدد</button><button type="button" class="p2-action" data-p2-review-bulk-restore>إعادة المؤرشف للمراجعة</button><small style="width:100%">الأرشفة تحفظ الرأي ولا تحذفه. الاستعادة تعيده إلى حالة انتظار المراجعة.</small></div>`;
      const cards = rows.map(r => {
        const status = String(r.status || 'pending');
        const singleAction = status === 'archived'
          ? `<button type="button" class="p2-action" data-p2-review="pending" data-id="${esc(r.id)}">إعادة للمراجعة</button>`
          : `<button type="button" class="p2-action" data-p2-review="approved" data-id="${esc(r.id)}">اعتماد ونشر</button><button type="button" class="p2-action danger" data-p2-review="rejected" data-id="${esc(r.id)}">رفض</button><button type="button" class="p2-action secondary" data-p2-review="archived" data-id="${esc(r.id)}">أرشفة</button>`;
        return `<article class="p2-card"><label style="display:flex;gap:7px;align-items:center;font-size:11px;color:#cbd5e1"><input type="checkbox" data-p2-review-select value="${esc(r.id)}" data-id="${esc(r.id)}" data-status="${esc(status)}" style="width:18px;height:18px"> تحديد هذا الرأي</label><b>${'★'.repeat(Math.max(1,Math.min(5,Number(r.rating)||1)))}</b><small>${esc(status)} · ${new Date(r.created_at).toLocaleString('ar-YE',{timeZone:'Asia/Aden'})}</small><p>${esc(r.comment)}</p><p class="p2-note">الاسم الظاهر: ${esc(r.user_name||'عميل')} — لا يظهر رقم الهاتف للعموم.</p><div class="p2-row">${singleAction}</div></article>`;
      }).join('');
      host.innerHTML = toolbar + (cards || '<p class="p2-note">لا توجد آراء للمراجعة.</p>');
      host.querySelector('[data-p2-review-select-all]')?.addEventListener('click',()=>host.querySelectorAll('[data-p2-review-select]').forEach(x=>x.checked=true));
      host.querySelector('[data-p2-review-clear]')?.addEventListener('click',()=>host.querySelectorAll('[data-p2-review-select]').forEach(x=>x.checked=false));
      host.querySelector('[data-p2-review-bulk-archive]')?.addEventListener('click',()=>bulkSetReviewStatus('archived'));
      host.querySelector('[data-p2-review-bulk-restore]')?.addEventListener('click',()=>bulkSetReviewStatus('pending',true));
      host.querySelectorAll('[data-p2-review]').forEach(b=>b.addEventListener('click',()=>moderateReview(b.dataset.id,b.dataset.p2Review)));
    } finally { reviewBusy=false; }
  }
  async function moderateReview(id,status) {
    if(!isOwner())return;
    try {const user=await sessionUser();const payload={status,moderated_at:new Date().toISOString(),moderated_by:user.id,published_at:status==='approved'?new Date().toISOString():null};const {error}=await SB().from('reviews').update(payload).eq('id',id);if(error)throw error;msg(status==='approved'?'تم اعتماد الرأي ليظهر للزوار.':status==='rejected'?'تم رفض الرأي.':'تمت أرشفة الرأي.');await loadOwnerReviews();await renderCloudPublicReviews();}
    catch(e){msg('تعذر مراجعة الرأي: '+e.message,true);}
  }
  async function renderCloudPublicReviews() {
    const host = $('v27-public-reviews');
    if (!host) return;
    if (!featureEnabled('customer_reviews')) {
      host.innerHTML = '<h3 class="text-lg font-black text-amber-300">⭐ آراء عملائنا</h3><p class="text-slate-300">عرض الآراء متوقف حالياً.</p>';
      return;
    }
    try {
      const sb = SB();
      if (!sb) return;
      const { data, error } = await sb.from('reviews').select('id,user_name,rating,comment,created_at')
        .eq('status', 'approved').order('created_at', { ascending: false }).limit(8);
      if (error) throw error;
      const cards = (data || []).map(r => `<article class="v27-review"><b class="text-amber-300">${'★'.repeat(Math.max(1, Math.min(5, Number(r.rating) || 1)))}</b><span class="text-slate-400 text-xs">${esc(r.user_name || 'عميل')}</span><p class="text-slate-100 mt-2 leading-7">${esc(r.comment || '')}</p></article>`).join('');
      host.innerHTML = '<h3 class="text-lg font-black text-amber-300">⭐ آراء عملائنا</h3>' + (cards || '<p class="text-slate-300 mt-2 text-sm">ستظهر هنا آراء العملاء بعد اعتمادها من الإدارة.</p>');
    } catch (e) {
      console.warn('Phase 2 cloud reviews are not available:', e.message);
    }
  }
  const profanity = [/\b(?:fuck|shit|bitch|asshole)\b/i, /(كس|قحبه|شرموط|كلب ابن|حيوان|منيوك)/i];
  async function submitCloudReview() {
    try {
      if(!featureEnabled('customer_reviews'))throw new Error('استقبال آراء العملاء متوقف حالياً.');
      const user=await sessionUser(), rating=Number($('customer-review-rating-v21')?.value||5), comment=String($('customer-review-message-v21')?.value||'').trim();
      if(comment.length<3||comment.length>800||rating<1||rating>5)throw new Error('اختر تقييماً من 1 إلى 5 واكتب رأياً بين 3 و800 حرف.');
      if(profanity.some(re=>re.test(comment)))throw new Error('يرجى حذف ألفاظ الإساءة أو السب قبل إرسال الرأي.');
      let localName='';try{localName=typeof currentUser!=='undefined'?(currentUser?.name||''):'';}catch(_){}const name=String(localName||window.currentUser?.name||user.user_metadata?.full_name||'عميل').slice(0,80);
      const {error}=await SB().from('reviews').insert({user_id:user.id,user_name:name,rating,comment,status:'pending'});
      if(error)throw error;
      $('customer-review-message-v21').value='';const st=$('review-sync-status-v21');if(st)st.textContent='وصل رأيك إلى الإدارة السحابية، وسيظهر للزوار بعد اعتماده.';
      alert('تم إرسال رأيك للمراجعة السحابية. لا يظهر للزوار قبل اعتماد الإدارة.');
    } catch(e){alert('تعذر إرسال الرأي: '+e.message);}
  }
  function installReviewHooks() {
    window.submitPrivateReviewV21 = submitCloudReview;
    window.publishPrivateReviewV21 = id => moderateReview(id,'approved');
    window.archivePrivateReviewV21 = id => moderateReview(id,'archived');
    window.renderCloudPublicReviews = renderCloudPublicReviews;
    const legacyHost=$('owner-feedback-v21');if(legacyHost){const legacySection=legacyHost.closest('section')||legacyHost;legacySection.hidden=true;}
    const old = window.renderOwnerOrdersPanelV21;
    if(typeof old==='function'&&!wrappedReviews){window.renderOwnerOrdersPanelV21=function(){const r=old.apply(this,arguments);if(isOwner())loadOwnerReviews().catch(e=>msg(e.message,true));return r;};wrappedReviews=true;}
    window.addEventListener('aseel:menu-bootstrap-ready',()=>renderCloudPublicReviews());
  }

  async function saveAvatarFile(file) {
    if(!featureEnabled('customer_avatars'))throw new Error('رفع صور الملف الشخصي متوقف من الإعدادات العامة.');
    validateImage(file,3*1024*1024);
    const user=await sessionUser(), path=`${user.id}/${Date.now()}-${uidKey()}.${fileExt(file)}`;
    await uploadObject('customer-avatars',path,file);
    const url=publicUrl('customer-avatars',path);
    const {data,error}=await SB().rpc('set_customer_avatar_path_v1',{p_avatar_url:url});
    if(error)throw error;
    if(data?.success!==true)throw new Error('لم يؤكد الخادم حفظ صورة الملف الشخصي.');
    if(data.profile_only===true){const {error:profileError}=await SB().auth.updateUser({data:{avatar_url:url}});if(profileError)throw profileError;}
    try {let profile=null;try{profile=typeof currentUser!=='undefined'?currentUser:null;}catch(_){}profile=profile||window.currentUser||(window.currentUser={});profile.profilePic=url;localStorage.setItem('almutamayiz_user_v9',JSON.stringify(profile));window.applyUserSession?.();}catch(_){}
    return url;
  }
  function bindProfilePhoto() {
    const b = $('v45-photo');
    if (!b || b.dataset.p2Avatar === '1') return;
    b.dataset.p2Avatar = '1';
    const choose = (capture) => {
      if (!featureEnabled('customer_avatars')) { alert('رفع الصور الشخصية متوقف من الإعدادات العامة.'); return; }
      if (capture && !featureEnabled('camera_feature')) { alert('ميزة الكاميرا متوقفة من الإعدادات العامة.'); return; }
      const input = document.createElement('input');
      input.type = 'file'; input.accept = 'image/jpeg,image/png,image/webp';
      if (capture) input.setAttribute('capture', 'user');
      input.onchange = async () => {
        const file = input.files?.[0]; if (!file) return;
        try { msg('جارٍ رفع الصورة الشخصية…'); await saveAvatarFile(file); alert('تم رفع الصورة الشخصية وحفظ رابطها في حسابك.'); msg('تم حفظ صورة الملف الشخصي في السحابة.'); }
        catch (e) { alert('تعذر رفع الصورة: ' + e.message); msg(e.message, true); }
      };
      input.click();
    };
    b.onclick = () => choose(false);
    const camera = document.createElement('button');
    camera.type = 'button'; camera.id = 'p2-avatar-camera'; camera.className = b.className || 'v21-primary';
    camera.textContent = 'التقاط صورة بالكاميرا'; camera.style.marginTop = '8px'; camera.onclick = () => choose(true);
    b.insertAdjacentElement('afterend', camera);
  }
  async function refreshReceiptInputAccess() {
    const input=$('p2-receipt-file'),status=$('p2-receipt-status');if(!input)return;
    let ready=false;
    try{const {data,error}=await SB().auth.getSession();ready=!error&&!!data?.session?.user;}catch(_){}
    input.dataset.p2AuthReady=ready?'1':'0';
    input.disabled=!ready||!featureEnabled('payment_receipts');
    if(!ready&&status)status.textContent='رفع الإيصال الخاص متاح بعد تسجيل الدخول بحساب العميل. للضيف يمكنك إرسال إشعار التحويل عبر واتساب.';
    else if(status&&featureEnabled('payment_receipts'))status.textContent='الإيصال يُحفظ في مساحة خاصة ولا يراه إلا صاحب الطلب والإدارة.';
  }
  function bindWalletAndReceipt() {
    if(wrappedWallet)return;
    const label=[...document.querySelectorAll('#tab-cart label')].find(x=>/اختر طريقة الدفع/.test(x.textContent||''));
    const walletList=label?.nextElementSibling;
    if(walletList&&!$('p2-wallet-other')){
      const other=document.createElement('button');other.id='p2-wallet-other';other.type='button';other.className='px-3.5 py-2 bg-gray-900 border border-amber-500/50 rounded-xl whitespace-nowrap font-bold';other.textContent='غيرها';other.onclick=()=>window.selectWallet?.('غيرها');walletList.appendChild(other);
    }
    const details=$('wallet-details');
    if(details&&!$('p2-other-method'))details.insertAdjacentHTML('beforeend','<label id="p2-other-method-wrap" hidden class="block mt-2 text-white">طريقة الدفع الأخرى<input id="p2-other-method" maxlength="80" class="w-full mt-1 rounded-lg bg-black border border-amber-500/40 p-2" placeholder="اكتب وسيلة الدفع"></label>');
    if(details&&!$('p2-receipt-file'))details.insertAdjacentHTML('beforeend','<label id="p2-receipt-wrap" class="block mt-2 text-white">إرفاق إيصال التحويل (اختياري)<input id="p2-receipt-file" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" class="w-full mt-1 rounded-lg bg-black border border-amber-500/40 p-2"><small id="p2-receipt-status" class="block mt-1 text-slate-300">الإيصال يُحفظ في مساحة خاصة ولا يراه إلا صاحب الطلب والإدارة.</small></label>');
    $('p2-other-method')?.addEventListener('input', e=>{selectedPaymentValue='غيرها: '+String(e.target.value||'').trim();});
    refreshReceiptInputAccess();
    if(!wrappedWallet&&typeof window.selectWallet==='function'){
      const old=window.selectWallet;
      window.selectWallet=function(value){
        selectedPaymentValue=String(value||'');
        const result=old.apply(this,arguments);
        const v=String(value||''),cash=/كاش|نقد/i.test(v),other=/^غيرها/.test(v);
        const o=$('p2-other-method-wrap'),f=$('p2-receipt-wrap'),d=$('wallet-details');
        if(o)o.hidden=!other;
        if(f)f.hidden=cash||!featureEnabled('payment_receipts');
        if(d){
          d.dataset.cash=cash?'1':'0';
          const copy=d.querySelector('button[onclick*="copyWalletNum"]');
          const help=d.querySelector('a[href*="wa.me"]');
          if(copy)copy.hidden=other||cash;
          if(help)help.hidden=other||cash;
          const walletLabel=d.querySelector('#selected-wallet-text');
          if(walletLabel)walletLabel.hidden=other||cash;
          if(other){d.classList.remove('hidden');}
        }
        if(cash){if($('p2-receipt-file'))$('p2-receipt-file').value='';if($('tx-id'))$('tx-id').value='';}
        return result;
      };
      wrappedWallet=true;
    }
    applyPaymentFeatureVisibility();
  }

  function installReceiptAuthWatcher() {
    const auth=SB()?.auth;
    if(receiptAuthWatcherRegistered||!auth?.onAuthStateChange)return;
    try{auth.onAuthStateChange((_event,session)=>{setTimeout(refreshReceiptInputAccess,100);if(session?.user)setTimeout(retryPendingReceipts,300);});receiptAuthWatcherRegistered=true;}catch(_){}
  }

  async function uploadReceiptForOrder(file, orderId) {
    if(!featureEnabled('payment_receipts'))throw new Error('رفع الإيصالات متوقف من الإعدادات العامة.');
    validateReceipt(file);
    const user=await sessionUser(), sb=SB();
    const existing=await sb.from('payment_receipts').select('id,status').eq('order_id',orderId).maybeSingle();
    if(existing.error)throw existing.error;
    if(existing.data)return {alreadyAttached:true,status:existing.data.status};
    const {data:order,error:orderError}=await sb.from('orders').select('id,user_id').eq('id',orderId).eq('user_id',user.id).maybeSingle();
    if(orderError)throw orderError;
    if(!order)throw new Error('الطلب لم يكتمل مزامنته في السحابة بعد. سيعاد إرفاق الإيصال تلقائياً عند تأكيد الطلب.');
    const path=`${user.id}/${orderId}/${Date.now()}-${uidKey()}.${fileExt(file)}`;
    await uploadObject('payment-receipts',path,file,file.type);
    const {error}=await sb.from('payment_receipts').insert({order_id:orderId,user_id:user.id,object_path:path,mime_type:file.type,size_bytes:file.size,status:'pending'});
    if(error){
      await sb.storage.from('payment-receipts').remove([path]).catch(()=>{});
      if(String(error.code||'')==='23505')return {alreadyAttached:true,status:'pending'};
      throw error;
    }
    return {alreadyAttached:false,status:'pending'};
  }
  const RECEIPT_DB='aseel_payment_receipts_p2', RECEIPT_STORE='pending';
  function receiptDb(){
    if(receiptQueueDbPromise)return receiptQueueDbPromise;
    receiptQueueDbPromise=new Promise((resolve,reject)=>{
      if(!('indexedDB' in window)){reject(new Error('التخزين الآمن المؤقت غير متاح على هذا المتصفح.'));return;}
      const req=indexedDB.open(RECEIPT_DB,1);
      req.onupgradeneeded=()=>{const db=req.result;if(!db.objectStoreNames.contains(RECEIPT_STORE))db.createObjectStore(RECEIPT_STORE,{keyPath:'orderId'});};
      req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error||new Error('تعذر فتح مخزن الإيصالات المؤقت.'));
    });
    return receiptQueueDbPromise;
  }
  async function savePendingReceipt(orderId,file){
    const db=await receiptDb();
    await new Promise((resolve,reject)=>{const tx=db.transaction(RECEIPT_STORE,'readwrite');tx.objectStore(RECEIPT_STORE).put({orderId:String(orderId),file,name:file.name||'receipt',type:file.type||'application/octet-stream',size:file.size||0,savedAt:new Date().toISOString()});tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error||new Error('تعذر حفظ الإيصال مؤقتاً.'));tx.onabort=()=>reject(tx.error||new Error('تم إلغاء حفظ الإيصال.'));});
  }
  async function readPendingReceipts(){
    const db=await receiptDb();
    return await new Promise((resolve,reject)=>{const tx=db.transaction(RECEIPT_STORE,'readonly'),req=tx.objectStore(RECEIPT_STORE).getAll();req.onsuccess=()=>resolve(req.result||[]);req.onerror=()=>reject(req.error||new Error('تعذر قراءة الإيصالات المحفوظة.'));});
  }
  async function deletePendingReceipt(orderId){
    const db=await receiptDb();
    await new Promise((resolve,reject)=>{const tx=db.transaction(RECEIPT_STORE,'readwrite');tx.objectStore(RECEIPT_STORE).delete(String(orderId));tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error||new Error('تعذر حذف الإيصال المؤقت.'));});
  }
  async function uploadQueuedReceipt(orderId){
    const key=String(orderId||'');if(!key||receiptQueueOps.has(key))return false;
    receiptQueueOps.set(key,true);
    try{
      const rows=await readPendingReceipts(),item=rows.find(x=>String(x.orderId)===key);if(!item)return false;
      const order=orderRowsSafe().find(x=>String(x.id)===key);
      if(!order||!(order.syncState==='synced'||order.fromCloud===true))return false;
      const file=item.file instanceof File?item.file:new File([item.file],item.name||'receipt',{type:item.type||'application/octet-stream'});
      const result=await uploadReceiptForOrder(file,key);
      await deletePendingReceipt(key);
      const status=$('p2-receipt-status');if(status)status.textContent=result.alreadyAttached?'يوجد إيصال مرتبط بهذا الطلب بالفعل.':'تم رفع الإيصال وربطه بالطلب؛ ينتظر مراجعة الإدارة.';
      if($('p2-receipt-file'))$('p2-receipt-file').value='';
      return true;
    }catch(e){
      const status=$('p2-receipt-status');if(status)status.textContent='الإيصال محفوظ مؤقتاً، وستُعاد محاولة رفعه عند توفر الجلسة والاتصال: '+e.message;
      return false;
    }finally{receiptQueueOps.delete(key);}
  }
  async function retryPendingReceipts(){
    if(!navigator.onLine)return false;
    try{const rows=await readPendingReceipts();for(const row of rows)await uploadQueuedReceipt(row.orderId);}catch(e){console.warn('Pending receipt retry postponed:',e.message);}
    return true;
  }
  window.v54RetryPendingReceipts=retryPendingReceipts;
  window.p2CurrentPaymentMethod = function(){
    const chosen=String(selectedPaymentValue || (typeof selectedWallet!=='undefined'?selectedWallet:'') || 'كاش عند التوصيل');
    if(/^غيرها/.test(chosen)){const other=String($('p2-other-method')?.value||'').trim();return other?'غيرها: '+other.slice(0,80):'غيرها';}
    if(/كاش|نقد/i.test(chosen))return 'كاش عند التوصيل';
    return chosen || 'كاش عند التوصيل';
  };
  function orderRowsSafe() {
    try { if (typeof ordersDB !== 'undefined' && Array.isArray(ordersDB)) return ordersDB; } catch (_) {}
    return Array.isArray(window.ordersDB) ? window.ordersDB : [];
  }
  function installReceiptCheckout() {
    if(wrappedCheckout||typeof window.confirmOrderV21!=='function')return;
    const old=window.confirmOrderV21;
    window.confirmOrderV21=function(){
      const file=$('p2-receipt-file')?.files?.[0]||null;
      const chosen=String(selectedPaymentValue || (typeof selectedWallet!=='undefined'?selectedWallet:'') || 'كاش عند التوصيل');
      const cash=/كاش|نقد/i.test(chosen);
      const other=/^غيرها/.test(chosen);
      const otherText=String($('p2-other-method')?.value||'').trim();
      if(cash&&!featureEnabled('cash_payments')){alert('الدفع النقدي متوقف حالياً من إعدادات التشغيل. اختر محفظة إلكترونية أو وسيلة متاحة.');return false;}
      if(other&&!featureEnabled('other_payments')){alert('طرق الدفع الأخرى متوقفة حالياً من إعدادات التشغيل.');return false;}
      if(!cash&&!other&&!featureEnabled('wallet_payments')){alert('المحافظ الإلكترونية متوقفة حالياً. اختر وسيلة دفع متاحة.');return false;}
      if(other&&otherText.length<2){alert('اكتب اسم وسيلة الدفع الأخرى أولاً.');$('p2-other-method')?.focus();return false;}
      if(file&&!cash){try{validateReceipt(file);}catch(e){alert(e.message);return false;}}
      const before=new Set(orderRowsSafe().map(o=>String(o.id)));
      const result=old.apply(this,arguments);
      const after=()=>{
        const rows=orderRowsSafe();
        const fresh=result?.order||rows.find(o=>!before.has(String(o.id)))||null;
        if(fresh&&other&&otherText){fresh.paymentMethod='غيرها: '+otherText.slice(0,80);try{localStorage.setItem('almutamayiz_orders_v13',JSON.stringify(rows));}catch(_){} }
        if(!file||cash||!fresh||result?.duplicate)return;
        const orderId=String(fresh.id||'');if(!orderId)return;
        const queuePromise=savePendingReceipt(orderId,file);
        receiptQueueSaveOps.set(orderId,queuePromise);
        const st=$('p2-receipt-status');if(st)st.textContent='تم حفظ الإيصال مؤقتاً بأمان. سيُرفع تلقائياً عند تأكيد حفظ الطلب في السحابة.';
        queuePromise.then(()=>{
          // If cloud sync completed before the local queue write, perform the upload now.
          const current=orderRowsSafe().find(o=>String(o.id)===orderId);
          if(current&&(current.syncState==='synced'||current.fromCloud===true))return uploadQueuedReceipt(orderId);
        }).catch(e=>{if(st)st.textContent='تعذر حفظ الإيصال مؤقتاً: '+e.message;}).finally(()=>receiptQueueSaveOps.delete(orderId));
      };
      if(result&&typeof result.then==='function')return result.then(v=>{after();return v;});
      setTimeout(after,0);return result;
    };
    wrappedCheckout=true;
  }

  function applyPermissionFeatureVisibility() {
    const camera=featureEnabled('camera_feature'), notifications=featureEnabled('notifications_feature');
    ['v45-camera-permission','v57-enable-camera'].forEach(id=>{const el=$(id);if(el)el.hidden=!camera;});
    const avatarButton=$('v45-photo'),avatarCamera=$('p2-avatar-camera');
    if(avatarButton){avatarButton.hidden=!featureEnabled('customer_avatars');if(featureEnabled('customer_avatars')&&!camera)avatarButton.textContent='اختيار صورة شخصية من المعرض';else avatarButton.textContent='اختيار صورة شخصية من المعرض أو الكاميرا';}
    if(avatarCamera)avatarCamera.hidden=!featureEnabled('customer_avatars')||!camera;
    ['v45-notification-permission','v57-enable-notifications'].forEach(id=>{const el=$(id);if(el)el.hidden=!notifications;});
    const overlay=$('v57-permission-onboarding');
    if(overlay){const cam=$('v57-enable-camera'),push=$('v57-enable-notifications');if(cam)cam.hidden=!camera;if(push)push.hidden=!notifications;}
  }
  function installPermissionVisibilityHook() {
    applyPermissionFeatureVisibility();
    if(permissionVisibilityWrapped)return;
    const old=window.v57OpenOptionalPermissionSettings;
    if(typeof old==='function'){
      window.v57OpenOptionalPermissionSettings=function(){const result=old.apply(this,arguments);setTimeout(applyPermissionFeatureVisibility,0);setTimeout(applyPermissionFeatureVisibility,120);return result;};
    }
    permissionVisibilityWrapped=true;
  }
  function mountIfReady() {
    installSettingsHook();
    installPermissionVisibilityHook();
    if($('v45-settings-body')&&isOwner())renderFeatureSettings();
    ensureOwnerPanel();bindProfilePhoto();bindWalletAndReceipt();refreshReceiptInputAccess();installReceiptAuthWatcher();installReceiptCheckout();installReviewHooks();applyPaymentFeatureVisibility();
  }
  const css=document.createElement('style');css.id='p2-control-center-style';css.textContent=`
  #p2-owner-control-center{margin:16px 0;border:1px solid #92752a;border-radius:16px;background:#0d1726;color:#fff;overflow:hidden}
  .p2-owner-shell>summary{padding:15px;background:#18263b;color:#f5d76e;font-weight:1000;cursor:pointer}
  .p2-owner-body{padding:13px;display:grid;gap:12px}.p2-owner-body section{background:#121f32;border:1px solid #334155;border-radius:12px;padding:12px;display:grid;gap:10px}.p2-owner-body h4{font-weight:1000;color:#f5d76e}
  .p2-owner-tabs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}.p2-owner-tabs button,.p2-action{border:1px solid #90752e;border-radius:10px;background:#d4af37;color:#111827;font-weight:900;padding:9px}.p2-owner-tabs button.active{background:#f8d95a;box-shadow:0 0 0 2px #fff3}.p2-action.secondary{background:#1e293b;color:#fff;border-color:#64748b}.p2-action.danger{background:#7f1d1d;color:#fff;border-color:#ef4444}.p2-action:disabled{opacity:.55}
  .p2-field{width:100%;margin-top:5px;background:#08111e;color:#fff;border:1px solid #475569;border-radius:9px;padding:9px}.p2-owner-body label{display:block;color:#e2e8f0;font-size:12px;font-weight:800}.p2-preview{display:block;max-width:190px;max-height:150px;object-fit:contain;border:1px solid #d4af37;border-radius:10px;margin:8px auto}.p2-note{font-size:11px;line-height:1.8;color:#cbd5e1}.p2-card-list{display:grid;gap:8px}.p2-card{padding:10px;border:1px solid #475569;border-radius:10px;background:#0b1321;display:grid;gap:7px}.p2-card small{color:#cbd5e1;font-size:10px}.p2-row{display:flex;flex-wrap:wrap;gap:6px}.p2-row button{flex:1;min-width:90px}.p2-feature-list{display:grid;gap:7px}.p2-toggle-row{display:flex!important;align-items:center;justify-content:space-between;gap:10px;background:#0b1321;border:1px solid #34445d;border-radius:10px;padding:10px}.p2-toggle-row span{display:grid;gap:3px}.p2-toggle-row small{font-size:10px;color:#cbd5e1;line-height:1.6;font-weight:500}.p2-toggle-row em{font-size:10px;color:#f5d76e;font-style:normal}.p2-toggle-row input{width:24px;height:24px;accent-color:#d4af37;flex:0 0 24px}
  @media(min-width:700px){.p2-owner-tabs{grid-template-columns:repeat(5,minmax(0,1fr))}}
  `;document.head.appendChild(css);

  window.addEventListener('v45-owner-dashboard-open',()=>setTimeout(mountIfReady,100));
  window.addEventListener('aseel:menu-bootstrap-ready',()=>{refreshPublicFeatureFlags();setTimeout(mountIfReady,150);});
  window.addEventListener('aseel:order-cloud-synced',e=>{const id=String(e.detail?.orderId||'');if(id){const pending=receiptQueueSaveOps.get(id);Promise.resolve(pending).catch(()=>{}).finally(()=>uploadQueuedReceipt(id));}});
  window.addEventListener('online',()=>retryPendingReceipts());
  installReceiptAuthWatcher();
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>{const host=$('v27-public-reviews');if(host)host.innerHTML='<h3 class="text-lg font-black text-amber-300">⭐ آراء عملائنا</h3><p class="text-slate-300 mt-2 text-sm">جارٍ تحميل الآراء المعتمدة…</p>';renderCloudPublicReviews();},{once:true});else renderCloudPublicReviews();
  window.addEventListener('load',()=>{refreshPublicFeatureFlags();mountIfReady();setTimeout(mountIfReady,900);setTimeout(retryPendingReceipts,1200);},{once:true});
  document.addEventListener('click',e=>{if(e.target.closest('#header-logo-img'))setTimeout(mountIfReady,700);});
  const observer=new MutationObserver(()=>{if($('tab-owner-dashboard')&&!$('p2-owner-control-center'))mountIfReady();if($('v45-settings-body')&&!$('p2-general-settings'))renderFeatureSettings();if($('v45-photo')&&!$('v45-photo').dataset.p2Avatar)bindProfilePhoto();applyPermissionFeatureVisibility();});
  observer.observe(document.documentElement,{childList:true,subtree:true});
})();
