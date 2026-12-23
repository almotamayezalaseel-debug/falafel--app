/* Release 55.8.0 — owner guide, dependable scroll controls, and safe owner management reference.
 * Static/offline-first. Does not contain credentials and does not change database schema.
 */
(function (root, doc) {
  'use strict';
  if (!root || !doc || root.__ASEEL_55_7_OWNER_GUIDE_RUNTIME__) return;
  root.__ASEEL_55_7_OWNER_GUIDE_RUNTIME__ = true;
  const $ = id => doc.getElementById(id);

  const guideSections = [
    {category:'التشغيل',title:'1. خريطة التطبيق ومكونات العمل',body:'التطبيق واجهة ويب تقدم المنيو والسلة والحساب وصفحة الإدارة. ملفات HTML وCSS تبني الواجهة، وملفات JavaScript تنفذ السلوك، وملفات assets تحفظ الصور والخطوط والأيقونات. ملف manifest يعرّف التثبيت، وملف app-shell-sw.js يدير تخزين ملفات الواجهة للعمل دون اتصال. لا يساوي وجود الصفحة في الهاتف أن البيانات وصلت إلى السحابة.'},
    {category:'التشغيل',title:'2. شاشة البداية والخصوصية والموافقة',body:'تظهر سياسة الخصوصية قبل أول استخدام عندما لا توجد موافقة محفوظة لهذا الإصدار من السياسة. الموافقة تُحفظ محلياً على الجهاز مع رقم السياسة وتاريخ الموافقة، ثم تُفتح الصفحة الرئيسية. تحديث رقم بناء التطبيق وحده لا يعني أن نص السياسة تغير، ولا ينبغي تغيير تاريخ السياسة إلا عند مراجعة نصها فعلياً. إذا علقت البداية: سجّل هل ظهرت السياسة، وهل مربع الموافقة يعمل، وهل زر المتابعة ينقل للرئيسية، ثم افحص وحدة تحكم المتصفح والأخطاء قبل تغيير سياسة الموافقة.'},
    {category:'التشغيل',title:'3. تسجيل العملاء والمالك والعامل',body:'تسجيل العميل يعتمد رقم الهاتف مع رمز الدولة وكلمة مرور. البريد وسيلة تواصل اختيارية، لا يجب إجباره كشرط لإنشاء حساب. حساب المالك يتطلب جلسة Supabase Auth وصلاحية الإدارة من بيانات الخادم؛ لا تمنح دور المالك محلياً ولا تُظهر لوحة الإدارة للعميل. لا يُنشأ حساب عامل من واجهة العميل ولا تُشارك كلمات مرور أو رموز تحقق.'},
    {category:'الطلبات',title:'4. إعداد الطلب وإتمامه',body:'راجع اسم العميل ورقم التواصل وطريقة الاستلام والأصناف والكميات والإضافات والمجموع. الأولوية العاجلة حمراء، والسريعة برتقالية، والعادية رمادية. رسوم التوصيل تظهر فقط لطلب التوصيل؛ يكتب العميل المبلغ المقترح، وتراجع الإدارة الموقع والمبلغ قبل قبول الطلب. لا تخلط رسوم التوصيل مع طلب محلي أو استلام من الفرع.'},
    {category:'الطلبات',title:'5. طرق إبلاغ الإدارة بالطلب',body:'زر «إتمام الطلب» يتيح ثلاث طرق: بدون إنترنت عبر الاتصال أو SMS، وعبر الإنترنت عبر واتساب أو البريد أو مشاركة الهاتف إلى التطبيقات المتاحة، وداخل التطبيق لحفظ الطلب محلياً وإرساله إلى لوحة الإدارة والسحابة عند توفر الاتصال. الاتصال وSMS يفتحان تطبيق الهاتف ولا يثبتان أن الإدارة استلمت الطلب. المشاركة الخارجية تبقى بانتظار تأكيد المستخدم ثم الإدارة. الطلب داخل التطبيق يبقى محلياً حتى يؤكد الخادم المزامنة؛ لا تعتبر رسالة الحفظ المحلي دليلاً على وصوله.'},
    {category:'الطلبات',title:'6. الطلبات دون اتصال والمزامنة',body:'عند انقطاع الإنترنت، يمكن عرض البيانات المحفوظة سابقاً وتجهيز الطلب. تحفظ بعض العمليات في ذاكرة الجهاز أو IndexedDB وتنتظر الاتصال، لكن لا تصل إلى الإدارة فوراً. بعد عودة الإنترنت يحاول التطبيق إرسال الطوابير؛ راجع نتيجة المزامنة وعدد العناصر المتبقية. لا تضغط زر التأكيد مرات متكررة ولا تحذف بيانات الموقع أو التخزين أثناء وجود طلبات غير متزامنة.'},
    {category:'التشغيل',title:'7. حالة الخدمة وساعات التشغيل',body:'الخيارات المعروضة للإدارة هي «متاحة دائماً»، «حسب الجدول»، «غير متاحة»، «صيانة»، أو إيقاف استقبال إضافات/طلبات وفق الخيارات المتاحة. الافتراضي في هذه النسخة هو إتاحة الخدمة باستمرار ما لم يحفظ المالك اختياراً مختلفاً. الجدول يفسر بتوقيت اليمن Asia/Aden. تغيير الحالة من لوحة الإدارة يتطلب تحقق المالك، ويجب التأكد من ظهور رسالة حفظ ومزامنة قبل افتراض وصول الإعداد إلى الأجهزة الأخرى.'},
    {category:'الإعدادات',title:'8. الإعدادات العامة والأذونات',body:'الإعدادات مقسمة إلى عام والحساب، الأذونات، إعدادات العرض، الخصوصية، التطبيق، والمساعدة. اختيار صورة من المعرض يتم عبر منتقي الصور ويعطي التطبيق الصورة التي اخترتها فقط. الكاميرا والموقع والإشعارات تعتمد أذونات نظام Android أو المتصفح؛ المفتاح داخل التطبيق يطلب أو يوقف استخدام الميزة لكنه لا يستطيع تجاوز رفض إذن النظام. البصمة/مفتاح المرور تتطلب دعم الجهاز والمتصفح وتسجيل اعتماد المالك.'},
    {category:'الإعدادات',title:'9. الصور والمنيو والأصناف',body:'صور الأيقونة والشعار والصور الأصلية موجودة في مجلد assets، وصور الأصناف موزعة في مجلدات الصور. لا تنقل index.html وحده؛ يجب رفع الملفات والمجلدات بجانبه كما هي. إذا ظهرت صور مفقودة، افحص المسار وحالة استجابة ملف الصورة والشبكة، ثم تحقق من Service Worker ونسخته. لا تضع روابط صور عشوائية؛ استخدم ملف الصورة الصحيح للصنف الصحيح.'},
    {category:'السحابة',title:'10. ما الذي تفعله الخدمات المتصلة',body:'Supabase Auth يدير الجلسات والهوية. Postgres يحفظ السجلات. سياسات RLS تحدد من يقرأ ويكتب. Storage يحفظ الصور والملفات. Realtime يرسل التغييرات إلى الأجهزة المتصلة. Edge Functions تنفذ عمليات خادمية خاصة. Firebase Cloud Messaging يرسل إشعارات الأجهزة. Vercel يستضيف ملفات الويب. Service Worker لا يحل محل قاعدة البيانات؛ هو يخزن ملفات الواجهة فقط.'},
    {category:'السحابة',title:'11. روابط أدوات الإدارة الرسمية',body:'تحتاج هذه اللوحات إلى تسجيل دخول المالك. لا تضع روابط أسرار أو مفاتيح أو كلمات مرور في هذا الدليل.',links:[['فتح التطبيق المنشور','https://falafel-app.vercel.app'],['مستودع الشيفرة على GitHub','https://github.com/almotamayezalaseel-debug/falafel--app'],['لوحة مشروع Supabase','https://supabase.com/dashboard/project/cvoicturjwrzqnqufjwu'],['لوحة Vercel','https://vercel.com/dashboard'],['لوحة Firebase','https://console.firebase.google.com/project/almotamayizalaseel-2361a']]},
    {category:'السحابة',title:'12. الإشعارات',body:'إذن الإشعارات يطلب من المستخدم، ويجب أن يكون إعداد Firebase للمشروع نفسه ورمز الجهاز صالحاً، وأن تكون أسرار حساب الخدمة محفوظة في أسرار الخادم فقط. حفظ إشعار كمسودة لا يعني إرساله. نجاح استدعاء FCM لا يثبت وصول الإشعار إلى هاتف فعلي؛ اختبر جهازاً مسجلاً وتحقق من النتيجة.'},
    {category:'الأمان',title:'13. كلمات المرور والأسرار والصلاحيات',body:'لا تضع Supabase service_role أو FIREBASE_SERVICE_ACCOUNT أو FIREBASE_SERVICE_ACCOUNT_B64 أو مفاتيح PEM أو كلمات المرور أو رموز المالك في index.html أو JavaScript أو ملف ZIP أو هذا الدليل. تبقى أسرار الخادم في Secret Manager/Edge Function Secrets. لا تغيّر سياسات RLS أو أدوار المالك أو SQL من دون مراجعة ونسخة احتياطية وخطة رجوع.'},
    {category:'الإدارة',title:'14. تعديل المحتوى من داخل لوحة المالك',body:'استخدم محررات الإدارة المتاحة لتعديل الأصناف والأسعار والصور والإضافات والفروع والمحافظ والعروض والنصوص وساعات التشغيل. احفظ التغيير ثم تحقق من رسالة نجاح وقراءة القيمة من جديد. بعض البيانات يمكن تعديلها داخل التطبيق؛ أما تغييرات JavaScript أو HTML أو Service Worker أو إعدادات الخادم فتحتاج إصدار ملفات جديداً ونشره من المستودع أو لوحة الاستضافة. دليل التشغيل يشرح الإجراء لكنه لا يحرر الكود أو يمنح صلاحيات استضافة تلقائياً.'},
    {category:'الإدارة',title:'15. النسخ الاحتياطي والاستعادة',body:'نزّل نسخة من الملفات والبيانات التي توفرها لوحة الإدارة قبل تغييرات كبيرة. نسخة المتصفح لا تساوي نسخة قاعدة البيانات، ولا تضمن نسخ ملفات Storage أو أسرار الخادم. لا تستعد نسخة قديمة فوق بيانات أحدث قبل التحقق من التاريخ والمحتوى. احتفظ بملف ZIP المعروف وبصمة SHA-256.'},
    {category:'النشر',title:'16. تحديث التطبيق ونشر نسخة جديدة',body:'فك ضغط الحزمة، وارفع جميع محتوياتها إلى جذر الفرع main مع المجلدات، وليس ملف ZIP وحده أو index.html منفرداً. يجب أن يشمل الرفع JavaScript وCSS والصور وmanifest وService Worker وملفات Supabase/Firebase العامة المسموح بها. أنشئ Preview، وافحص شاشة البداية والدخول والمنيو والصور والسلة والإدارة والإعدادات والتمرير والعمل دون اتصال. بعد نجاح Preview يمكن نشر Production. لا تنفذ SQL لمجرد تغيير إصدار واجهة ما لم يصدر ملف SQL مستقل مع تعليمات واضحة.'},
    {category:'التشخيص',title:'17. إذا علقت شاشة البداية أو الخصوصية',body:'افحص أولاً ظهور كل ملفات JavaScript وعدم وجود 404، ثم أخطاء Console. جرّب HTTPS في نافذة خاصة، وتحقق من أن زر الموافقة مرتبط بمسار واحد، وأنه لا يوجد معالج قديم يعيد شاشة الترحيب. امسح بيانات Service Worker/cache للتطبيق فقط بعد التأكد أن الطلبات المعلقة تمت مزامنتها. لا تغيّر رقم السياسة أو التاريخ لعلاج خطأ JavaScript.'},
    {category:'التشخيص',title:'18. إذا لم تظهر الصور',body:'تأكد من رفع مجلدات assets كاملة وبالأسماء نفسها، ومن أن case-sensitive paths مطابقة. افتح رابط صورة واحدة عبر HTTPS؛ افحص رمز HTTP وContent-Type. تحقق من أن ملفات الصور مدرجة في Service Worker وأن إصدار Cache تغير. فتح index.html منفرداً من مدير الملفات قد يمنع تحميل ملفات مرتبطة أو صلاحيات PWA؛ اختبر الحزمة كاملة عبر عنوان HTTPS.'},
    {category:'التشخيص',title:'19. إذا لم تظهر إعدادات المالك الجديدة',body:'تأكد من تحميل APP_RELEASE_55_5_STABILITY_SETTINGS.js وAPP_RELEASE_55_6_COMPAT_RUNTIME.js وAPP_RELEASE_55_7_OWNER_GUIDE_ORDER_FLOW.js من المسار نفسه. تحقق من عدم وجود 404 أو خطأ SyntaxError، ومن أن زر القائمة يستدعي مداخل الإعدادات الموحدة. افحص إصدار الصفحة ونسخة Service Worker؛ تحديث index.html وحده قد يترك ملفات JS القديمة.'},
    {category:'التشخيص',title:'20. إذا لم تختف أشرطة التنقل أثناء السحب',body:'يجب أن يكون السحب داخل مساحة المحتوى لا داخل نافذة منبثقة أو لوحة إعدادات. عند تحريك المحتوى للأعلى تختفي الأشرطة، وعند الرجوع للأسفل أو الوصول لأعلى الصفحة تظهر. إذا لم يحدث ذلك، افحص عنصر التمرير الفعلي، وارتفاعه، وoverflow-y، وأخطاء ملف توافق التمرير. عناصر النوافذ المنبثقة والقائمة الجانبية مستثناة كي لا تختفي أثناء استخدامها.'},
    {category:'التشخيص',title:'21. الفرق بين فتح الملف محلياً وفتح الرابط',body:'فتح index.html من التنزيلات غالباً يستخدم file:// أو content://، ولا يساوي التشغيل من HTTPS. Service Worker يحتاج سياقاً آمناً، وبعض الأذونات والروابط والملفات الخارجية تتصرف بشكل مختلف. معاينة الملف المحلي تفيد في رؤية النصوص والتنسيق وبعض JavaScript، لكنها ليست اختباراً نهائياً لتسجيل الدخول أو الخريطة أو الإشعارات أو المزامنة. الاختبار الحاسم يكون على Preview HTTPS.'},
    {category:'الحدود',title:'22. ما الذي لا يمكن تغييره من الدليل',body:'هذا المرجع يشرح ويبحث ويربطك بأدوات الإدارة، ولا يشغل أوامر سحابية ولا يغير قاعدة البيانات ولا ينشر ملفات برمجية بنفسه. كل تعديل يظهر في لوحة الإدارة فقط إذا كانت له أداة تحرير فعلية محفوظة ومربوطة بالخادم. تغييرات الشيفرة والسياسات والأسرار تحتاج صلاحية وأداة نشر أو لوحة الخدمة المناسبة.'},
    {category:'الأمان',title:'23. حماية لقطات الشاشة وحدود نسخة الويب',body:'هذه النسخة تعمل كتطبيق ويب قابل للتثبيت (PWA) داخل المتصفح. لا يوفر المتصفح واجهة موثوقة تمنع نظام Android أو iOS من التقاط لقطة شاشة في كل الأجهزة؛ لذلك لا يوجد مفتاح داخل هذه النسخة يضمن منع التصوير. منع لقطات الشاشة في Android يتطلب تطبيقاً أصلياً أو غلافاً أصلياً يطبق FLAG_SECURE على نافذة التطبيق. وعلى iOS تختلف القيود ولا يمكن الادعاء بمنع كل اللقطات بالطريقة نفسها. لا تفعّل مفتاحاً شكلياً ولا تعرض بيانات حساسة على أساس وجود حماية تصوير.'},
    {category:'الإدارة',title:'24. التحديد الجماعي والأرشفة والحذف الآمن',body:'تدعم قائمة العملاء التحديد الجماعي للإيقاف وإعادة التفعيل مع إبقاء الطلبات والنقاط. تدعم قائمة العاملين التحديد الجماعي لإيقاف العامل أو إعادة تفعيله بعد ربط حسابه؛ العامل غير المفعّل لا يُفعّل يدوياً. تدعم الآراء الأرشفة والاستعادة. الأصناف يمكن تعطيلها وإعادة تفعيلها. طلبات الاستبدال لها اعتماد أو رفض، ويحدث خصم النقاط مرة واحدة عند تأكيد التسليم. لا تحذف الطلبات أو قيود النقاط أو سجلات العامل المرتبطة؛ جدول الطلبات الحالي لا يحتوي حقل أرشفة سحابياً، لذا لا تظهر أرشفة مشتركة للطلبات في هذه النسخة. استخدم الإيقاف أو الأرشفة التي يدعمها كل قسم فقط.'}
  ];
  function ensureOwnerHandbook() {
    const ownerPanel = $('tab-owner-dashboard');
    if (!ownerPanel) return false;
    $('v55-owner-handbook')?.remove();
    const box = doc.createElement('section');
    box.id = 'v55-owner-handbook';
    box.dir = 'rtl';
    box.style.cssText = 'margin:14px 0;padding:16px;border:1px solid #d5b44a;border-radius:20px;background:#f8faf7;color:#1b3026;box-shadow:0 10px 28px #0002';
    const categories = ['الكل', ...new Set(guideSections.map(s => s.category))];
    box.innerHTML = `<header style="display:flex;align-items:center;gap:10px;flex-wrap:wrap"><div style="font-size:25px">📘</div><div style="flex:1"><h2 style="margin:0;color:#075b43;font-weight:1000;font-size:19px">دليل التشغيل والعمل</h2><p style="margin:4px 0 0;color:#52645a;font-size:11px;line-height:1.8">مرجع داخل لوحة المالك للشرح والبحث والتشخيص والروابط المهمة، دون الحاجة إلى حفظ تفاصيل الملفات.</p></div><span style="font-size:10px;font-weight:900;color:#075b43;background:#e5f4e9;padding:6px 9px;border-radius:999px">55.8</span></header>
      <div style="position:sticky;top:8px;z-index:3;background:#f8faf7;padding:10px 0 8px"><label for="v557-handbook-search" style="display:block;color:#075b43;font-size:12px;font-weight:900;margin:0 0 5px">ابحث في دليل التشغيل والعمل</label><input id="v557-handbook-search" type="search" autocomplete="off" placeholder="مثلاً: الخصوصية، الصور، الطلبات، الإشعارات، النشر…" style="width:100%;min-height:46px;border:1px solid #9eb8a6;border-radius:13px;background:#fff;color:#14271e;padding:10px 13px;font-size:14px;outline-color:#0c7a53;box-sizing:border-box"><div id="v557-handbook-categories" style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">${categories.map((c,i)=>`<button type="button" data-v557-category="${c}" aria-pressed="${i===0?'true':'false'}" style="border:1px solid #b7cbbd;background:${i===0?'#075b43':'#fff'};color:${i===0?'#fff':'#27513d'};padding:7px 10px;border-radius:999px;font-size:10px;font-weight:900">${c}</button>`).join('')}</div></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin:4px 0 10px"><button type="button" id="v557-handbook-expand" style="background:#d9eee0;color:#075b43;padding:8px 11px;border-radius:10px;font-size:11px;font-weight:900">فتح كل الأقسام</button><button type="button" id="v557-handbook-clear" style="background:#e8edf0;color:#334155;padding:8px 11px;border-radius:10px;font-size:11px;font-weight:900">مسح البحث</button></div>
      <p id="v557-handbook-count" role="status" style="font-size:10px;color:#52645a;margin:4px 0 8px">24 موضوعاً في الدليل.</p><div id="v55-handbook-sections" style="display:grid;gap:8px">${guideSections.map((item,i)=>`<details data-v557-guide="1" data-category="${item.category}" style="border:1px solid #d6e1d8;background:#fff;border-radius:13px;padding:0 12px"><summary style="cursor:pointer;padding:12px 2px;color:#075b43;font-size:13px;font-weight:900">${item.title}<span style="float:left;font-size:10px;color:#6a8373;background:#edf5ef;padding:3px 7px;border-radius:999px">${item.category}</span></summary><div style="white-space:pre-line;font-size:12px;line-height:2;color:#243b2e;margin:0 2px 12px">${item.body.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')}${item.links?.length ? '<div style="display:grid;gap:7px;margin:10px 0">'+item.links.map(([label,url])=>'<a href="'+url+'" target="_blank" rel="noopener noreferrer" style="display:block;padding:10px 12px;border-radius:10px;background:#eaf4ed;color:#075b43;text-decoration:underline;font-weight:900;font-size:11px">'+label+' ↗</a>').join('')+'</div>' : ''}</div></details>`).join('')}</div><p style="font-size:10px;line-height:1.8;color:#64756a;margin:12px 0 0">الروابط تفتح لوحات الخدمة الرسمية بعد تسجيل الدخول. لا تُدخل مفاتيح سرية في الدليل. دليل التشغيل مرجع إرشادي؛ تعديل الشيفرة أو أسرار الخادم أو النشر يتطلب صلاحيات وأدوات الخدمة.</p>`;
    ownerPanel.insertBefore(box, ownerPanel.firstChild);
    let activeCategory = 'الكل';
    const search = $('v557-handbook-search');
    const details = [...box.querySelectorAll('details[data-v557-guide]')];
    const apply = () => {
      const q = String(search?.value || '').trim().toLocaleLowerCase('ar');
      let visible = 0;
      details.forEach(d => {
        const matchesCategory = activeCategory === 'الكل' || d.dataset.category === activeCategory;
        const matchesText = !q || d.textContent.toLocaleLowerCase('ar').includes(q);
        const show = matchesCategory && matchesText;
        d.hidden = !show;
        if (show) visible++;
      });
      const count = $('v557-handbook-count');
      if (count) count.textContent = `تظهر ${visible} من ${details.length} موضوعاً.`;
    };
    search?.addEventListener('input', apply);
    $('v557-handbook-categories')?.addEventListener('click', event => {
      const btn = event.target?.closest?.('[data-v557-category]'); if (!btn) return;
      activeCategory = btn.dataset.v557Category || 'الكل';
      box.querySelectorAll('[data-v557-category]').forEach(b => {
        const active = b === btn; b.setAttribute('aria-pressed', String(active));
        b.style.background = active ? '#075b43' : '#fff'; b.style.color = active ? '#fff' : '#27513d';
      });
      apply();
    });
    $('v557-handbook-expand')?.addEventListener('click', event => {
      const shown = details.filter(d => !d.hidden); const shouldOpen = shown.some(d => !d.open);
      shown.forEach(d => d.open = shouldOpen); event.currentTarget.textContent = shouldOpen ? 'إغلاق الأقسام الظاهرة' : 'فتح كل الأقسام';
    });
    $('v557-handbook-clear')?.addEventListener('click', () => { if (search) search.value=''; activeCategory='الكل'; box.querySelectorAll('[data-v557-category]').forEach((b,i)=>{const a=i===0;b.setAttribute('aria-pressed',String(a));b.style.background=a?'#075b43':'#fff';b.style.color=a?'#fff':'#27513d';});apply();search?.focus(); });
    apply();
    return true;
  }
  root.ensureOwnerHandbook = ensureOwnerHandbook;
  try { ensureOwnerHandbook = ensureOwnerHandbook; } catch (_) {}
  doc.addEventListener('v46-owner-ready', () => { ensureOwnerHandbook(); }, true);
  if (root.currentUser?.role === 'owner') ensureOwnerHandbook();

  /* One scroll policy: content scrolls upward => hide both bars; downward => show both. */
  const ignored = '#bot-msgs,#notif-list,.sidebar,.sidebar-backdrop,[role="dialog"],#v555-settings-overlay,#privacy-policy-modal,#v39-first-screen,.v56-owner-drawer-panel,.v45-panel,#v557-order-method-dialog,#v55-owner-handbook';
  const style = doc.createElement('style');
  style.id = 'aseel-v557-scroll-style';
  style.textContent = `
    #main-header,.bottom-nav{transition:transform .25s ease,opacity .2s ease!important;will-change:transform}
    #main-header.a557-hidden{transform:translate3d(0,-115%,0)!important;opacity:0!important;pointer-events:none!important}
    .bottom-nav.a557-hidden{transform:translate3d(0,115%,0)!important;opacity:0!important;pointer-events:none!important}
    @media(prefers-reduced-motion:reduce){#main-header,.bottom-nav{transition:none!important}}
  `;
  doc.head.appendChild(style);
  function setBars(show) {
    const header = $('main-header');
    header?.classList.toggle('a557-hidden', !show);
    doc.querySelectorAll('.bottom-nav').forEach(nav => nav.classList.toggle('a557-hidden', !show));
    // Remove stale class names used by the older scroll patches.
    header?.classList.remove('a556-header-hidden','p1-header-hidden');
    doc.querySelectorAll('.bottom-nav').forEach(nav => nav.classList.remove('a556-bottomnav-hidden','p1-bottomnav-hidden'));
    doc.documentElement.classList.toggle('a557-bars-hidden', !show);
  }
  function isIgnored(el) { try { return !!el?.closest?.(ignored); } catch (_) { return false; } }
  function nearestScroll(el) {
    let node = el?.nodeType === 1 ? el : el?.parentElement;
    while (node && node !== doc.body && node !== doc.documentElement) {
      if (isIgnored(node)) return null;
      try {
        const css = root.getComputedStyle(node);
        if (node.scrollHeight > node.clientHeight + 8 && /(auto|scroll|overlay)/.test(css.overflowY || '')) return node;
      } catch (_) {}
      node = node.parentElement;
    }
    return doc.scrollingElement || doc.documentElement;
  }
  let lastRoot = 0;
  const lastForNode = new WeakMap();
  function handleScroll(event) {
    if (isIgnored(event?.target)) return;
    const src = nearestScroll(event?.target);
    if (!src) return;
    const isRoot = src === (doc.scrollingElement || doc.documentElement);
    const position = Math.max(0, Number(isRoot ? (root.scrollY || src.scrollTop) : src.scrollTop) || 0);
    const previous = isRoot ? lastRoot : (lastForNode.get(src) || 0);
    const delta = position - previous;
    if (isRoot) lastRoot = position; else lastForNode.set(src, position);
    if (position <= 16 || delta < -2) setBars(true);
    else if (delta > 2 && position > 30) setBars(false);
  }
  root.addEventListener('scroll', handleScroll, {passive:true});
  doc.addEventListener('scroll', handleScroll, {passive:true,capture:true});
  let lastTouchY = null;
  doc.addEventListener('touchstart', event => { if (isIgnored(event.target)) {lastTouchY=null;return;} lastTouchY = event.touches?.[0]?.clientY ?? null; }, {passive:true,capture:true});
  doc.addEventListener('touchmove', event => {
    if (isIgnored(event.target)) {lastTouchY=null;return;}
    const y=event.touches?.[0]?.clientY; if (typeof y!=='number'||lastTouchY===null){lastTouchY=y??null;return;}
    const fingerDelta=y-lastTouchY; lastTouchY=y;
    if (fingerDelta < -3) setBars(false); else if (fingerDelta > 3) setBars(true);
  }, {passive:true,capture:true});
  doc.addEventListener('touchend', () => {lastTouchY=null;}, {passive:true,capture:true});
  doc.addEventListener('wheel', event => {if(isIgnored(event.target))return;if(event.deltaY>2)setBars(false);else if(event.deltaY< -2)setBars(true);},{passive:true,capture:true});
  doc.addEventListener('click', event => { if(event.target?.closest?.('.nav-item,[data-tab],#sidebar a')) setBars(true); }, true);
  root.addEventListener('resize', () => setBars(true), {passive:true});
  root.addEventListener('orientationchange', () => setBars(true), {passive:true});
  doc.addEventListener('aseel:main-ui-ready', () => setBars(true));
  root.addEventListener('pageshow', () => setBars(true));
  root.ASEEL_SETTINGS_SCROLL_COMPAT = Object.freeze({version:'55.8.0',showBars:()=>setBars(true),hideBars:()=>setBars(false),handleScroll});
  doc.documentElement.dataset.aseelSettingsRuntime='55.8.0';
  setBars(true);
})(window, document);
