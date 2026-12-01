# تقرير نشر المصادقة — المرحلة 3B

**التاريخ:** 29 نوفمبر 2026 — 06:47:59 بتوقيت آسيا/عدن  
**الحالة:** تم النشر بنجاح؛ اختبارات HTTP والمصادقة الحية متوقفة مؤقتًا.

## قرار النشر

نُشرت Edge Function باسم `v54-customer-phone-auth` في مشروع Supabase `cvoicturjwrzqnqufjwu`، وليس باسم `v54-auth`.

سبب الاسم: التطبيق يستدعي صراحة `v54-customer-phone-auth` في `V54_CUSTOMER_PHONE_AUTH_RUNTIME.js` و`V53_WORKER_AUTH_RUNTIME.js`. نشر اسم آخر لا يخدم الاستدعاء الحالي.

## نتيجة Supabase

- الحالة: `ACTIVE`.
- الإصدار: `1`.
- Function ID: `3df0aec4-e858-4918-81cc-8d808c586c46`.
- `verify_jwt=false` لهذه الوظيفة وحدها.
- `import_map=true`.
- الملفات: `index.ts`, `core.js`, `deno.json`.
- Remote bundle SHA-256: `639b1d57cc8d35e5bd9241d600c800fb475cd735b17923268b5a9f08a6e3550e`.

قائمة الوظائف بعد النشر:

| الوظيفة | Status | Version | verify_jwt |
|---|---|---:|---|
| `v54-auth` | ACTIVE | 1 | true |
| `v54-customer-phone-auth` | ACTIVE | 1 | false |

لم نغير `v54-auth` أو نحذفها.

## الأسرار

المالك أكد يدويًا وجود `V54_AUTH_HMAC_SECRET` و`V54_ALLOWED_ORIGINS` في Supabase Secrets. لم تُقرأ القيم ولم تُنسخ أو تُرسل. لا توجد طريقة ضمن الأدوات المستخدمة لإثبات قيم environment runtime قبل أول invocation.

## الاختبارات

- الاختبارات المحلية: `npm run test:v54` → 33 PASS / 0 FAIL / 0 SKIP.
- استرجاع الوظيفة المنشورة والملفات الثلاثة: PASS.
- فحص إعدادات الوظيفة: PASS.
- HTTP OPTIONS/CORS: BLOCKED بسبب DNS من بيئة التنفيذ.
- Edge invocation/startup: NOT TESTED.
- لا توجد سجلات invocation للوظيفة الجديدة في استعلام السجلات بعد النشر.
- لا يوجد حساب test مستقل ولم تجرِ أي عملية تسجيل/دخول حي.

## قاعدة البيانات

Baseline قبل وبعد النشر متطابق: customers=1، workers=2، orders=0، points_redemptions=0، points_ledger=0، auth_attempts=0، recovery_codes=0، auth_link_requests=0، number_registry=3.

لم تُطبق SQL أو تتغير Auth settings أو بيانات حقيقية.

## الخطوة اللازمة لاستكمال 3B

1. توفير رقم يمني مخصص للاختبار، غير مرتبط بأي عميل أو عامل أو مالك حقيقي.
2. إجراء أول HTTP OPTIONS/POST من اتصال يستطيع الوصول إلى Supabase.
3. إنشاء حساب Auth + Customer test بموافقة المالك فقط.
4. تنفيذ مصفوفة الاختبار كاملة ومقارنة الأعداد بعد الاختبارات.

لا تبدأ 3C أو الصور أو النشر النهائي قبل إغلاق هذا الاختبار وتثبيت checkpoint جديد.

## تحديث بعد استلام رقم مرشح للاختبار — 29 نوفمبر 2026

### فحص الرقم دون كتابة

- وصل رقم مرشح واسم ملف اختبار من المالك؛ لم تُحفظ البيانات الشخصية الخام في التقرير.
- فحص lookup من قاعدة البيانات: لا يوجد سجل عميل مطابق (`not_found`)، ولا سجل عامل مطابق (`not_found`)، و`is_worker_phone=false`.
- فحص Auth metadata: لا يوجد أي مستخدم يطابق الرقم في `raw_user_meta_data` أو `raw_app_meta_data`، ولا حساب مالك بتطابق metadata.
- الرقم نفسه معروف في بيانات المشروع السابقة باعتباره رقم التواصل الرسمي للمطعم؛ لذلك لم يُعامل تلقائيًا كرقم اختبار مستقل. نحتاج تأكيد المالك بأنه مخصص للاختبار فقط وليس رقم حساب مالك أو رقم تشغيل فعلي.

### محاولة الاتصال الحي

- `curl OPTIONS` إلى `https://cvoicturjwrzqnqufjwu.supabase.co/functions/v1/v54-customer-phone-auth` لم يصل إلى المضيف: `curl: (6) Could not resolve host`.
- لم يصل POST ولم تُنفذ عملية تسجيل؛ لا يوجد حساب test.
- سجل Edge للوظيفة الجديدة: 0 invocations بحسب استعلام المسار.
- الحالة: Edge deployment PASS؛ runtime/CORS HTTP BLOCKED؛ signup/login/recovery live tests BLOCKED.

### أثر البيانات

لم تتغير الأعداد: customers=1، workers=2، orders=0، points_redemptions=0، points_ledger=0، auth_attempts=0، recovery_codes=0، auth_link_requests=0، number_registry=3.

لم تُطبق أي SQL ولم تتغير إعدادات Auth أو الوظائف الأخرى.

## ملحق — تجهيز عامل الاختبار في شارع مجاهد — 29 نوفمبر 2026

- فحص الرقم المخصص للعامل بالقراءة فقط: customer=`not_found`، worker=`not_found`، `v54_is_worker_phone=false`، وتطابق Auth metadata=0.
- الفرع الرئيسي «شارع مجاهد» نشط في `branches_v22`، ID `a2200000-0000-4000-8000-000000000001`.
- لم يُنشأ سجل العامل؛ `owner_create_worker_v53` يتطلب جلسة Owner JWT حقيقية غير متاحة في سياق التنفيذ. لم يُتجاوز الحارس ولم ينفذ SQL كتابة.
- اكتشاف عيب في worker enrollment: الواجهة تطلب بريدًا إلكترونيًا ثم تستخدم `auth.signUp`، مع أن سياسة المشروع تعتمد الهاتف وكلمة المرور والبريد اختياري. كذلك `claim_worker_account_v53` يجعل `must_change_password=false` بعد claim. يُصلح ذلك في 3C قبل تفعيل العامل.
- كلمة مرور الاختبار لم تُكتب في التقرير أو ملفات المشروع.
- خط الأساس بعد الفحص: customers=1, workers=2, orders=0, redemptions=0, points_ledger=0, auth_attempts=0, recovery_codes=0, link_requests=0, number_registry=3, auth.users=3.
- اختبارات محلية: 33 PASS / 0 FAIL / 0 SKIP؛ JavaScript inline 36/36 PASS.
