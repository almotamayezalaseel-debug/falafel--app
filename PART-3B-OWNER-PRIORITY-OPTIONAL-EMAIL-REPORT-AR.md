# تقرير نقطة الاستكمال — إصلاح البريد الاختياري وتأجيل العامل

## الملخص

تمت مراجعة نقطة حفظ 3B الأخيرة، واعتماد قرار المالك بتأجيل إنشاء العامل التجريبي بالكامل إلى نهاية المشروع. الأولوية القادمة هي إصلاح دخول المالك ولوحته؛ لا يُطلب من المالك استخدام التطبيق قبل إثبات عمل مدخل المالك.

## ما تم تعديله محليًا

1. `index.html`: حقل بريد التواصل للعميل غير إلزامي عند تحميل الصفحة؛ لم يعد JavaScript يعيد ضبطه إلى required. كذلك البريد الداخلي المخفي لم يعد شرطًا لتسجيل العميل.
2. `V54_CUSTOMER_PHONE_AUTH_RUNTIME.js`: توحيد نص البريد على أنه اختياري.
3. `tests/v54-integration-static.test.js`: تقوية الاختبار حتى يفشل إذا عاد شرط البريد الإجباري في الصفحة أو عند load.
4. تحديث README وسجل الحالة وخارطة الطريق والـManifest وملف التحقق والتقرير وPrompt المتابعة.

لم يتم تعديل source Edge المنشور أو RPC أو قاعدة البيانات؛ فهذه الطبقات كانت تقبل البريد الاختياري أصلًا.

## أدلة طبقة الخادم والقاعدة

- Edge: `normalizeContactEmail(body.contactEmail)`؛ الفراغ يعود null، وتستمر العملية دون خطأ.
- RPC: `v54_create_customer_profile` يعرّف `v_email := nullif(lower(trim(coalesce(p_contact_email,''))), '')`، ولا يرفض البريد إلا عند وجود قيمة غير صحيحة، ويخزن NULL عند غياب البريد.
- `customers.email` nullable.
- `customer_auth_link_requests_v54.proposed_email` nullable.

النتيجة: لا توجد ضرورة إلى SQL migration لجعل بريد العميل اختياريًا.

## مراجعة العامل — مؤجل

- `workers` وجدول الفروع والأعمدة المطلوبة موجودة.
- `workers` لا يحتوي عمود email حقيقي.
- `owner_create_worker_v53` و`claim_worker_account_v53` موجودان، والأول يتطلب Owner JWT.
- `V53_WORKER_AUTH_RUNTIME.js` الحالي يفرض بريدًا حقيقيًا في تسجيل العامل ويستخدم email signUp؛ لا يُستخدم الآن. يجب إعادة بنائه إلى phone-only server-side في المرحلة المناسبة.
- `claim_worker_account_v53` الحالي يضبط `must_change_password=false` عند claim؛ يجب إصلاحه قبل إنشاء عامل مستقبلي.
- لا يتم إنشاء سجل أو دعوة أو Auth user للعامل إلا في نهاية المشروع وبعد نجاح دخول المالك ولوحته واختبارات القبول، وينشئه المالك من لوحة التحكم بنفسه.

## قاعدة البيانات

تمت مراجعة الأعمدة والتواقيع قراءة فقط. لا تغييرات على صفوف العملاء أو العمال أو الطلبات أو النقاط أو سجل الأرقام. لم تُنشأ أي migration ولم تتغير Auth settings.

خط الأساس: customers=1; workers=2; orders=0; points_redemptions=0; points_ledger=0; auth_attempts=0; recovery_codes=0; auth_link_requests=0; number_registry=3; auth.users=3.

## اختبارات

- `npm run test:v54`: 33 PASS / 0 FAIL / 0 SKIP.
- Inline JS: 36/36 PASS.
- Customer/worker/owner/orders runtime + V54 core syntax: PASS.
- HTTP/CORS/Auth live: BLOCKED / NOT TESTED بسبب DNS من بيئة التنفيذ؛ لا يوجد حساب اختبار ولا استدعاء حي.
- Deno check: NOT TESTED.

## لم يحدث

لا عامل تجريبي، لا حساب Auth جديد، لا SQL، لا Auth settings، لا GitHub push، لا Vercel/Cloudflare deploy، ولا APK.

## الترتيب الملزم القادم

1. إصلاح دخول المالك السحابي ولوحة التحكم من الهاتف.
2. اختبار JWT والجلسة واستعادة الجلسة والخروج وrole routing وعدم إظهار لوحة المالك لغيره.
3. إكمال إصلاح customer integration واختبارات الهاتف والبريد الاختياري.
4. مواصلة مراحل الصور والوظائف والإعدادات والمزامنة وOffline والمساعد والقبول.
5. في نهاية المشروع وبعد موافقة المالك فقط، إصلاح worker phone-only ومسار تغيير كلمة المرور الأولى، ثم يقوم المالك بإنشاء العامل من لوحة التحكم.
6. Release Candidate وQA وأمن وSHA-256 وخطة نشر/رجوع، ثم Cloudflare بموافقة مستقلة.
