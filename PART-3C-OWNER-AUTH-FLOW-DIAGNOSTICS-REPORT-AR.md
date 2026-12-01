# تقرير المرحلة 3C — تشخيص مساري دخول المالك المحلي والسحابي

**التاريخ:** 29 نوفمبر 2026  
**النسخة المصدر:** `PART-3C-OWNER-DASHBOARD-HANG-FIX-CHECKPOINT.zip` فقط  
**معرّف الحزمة الناتجة:** `PART-3C-OWNER-AUTH-FLOW-DIAGNOSTICS-2`

## 1. بلاغ المالك والصور

وصلت صورتان من معاينة محلية على العنوان `localhost:8080`:

- شاشة «دخول المالك عبر الإنترنت» تبقى على رسالة بدء التحقق.
- شاشة «دخول المالك بدون إنترنت» تبقى على رسالة فحص كلمة المرور المحلية.

الصورة تثبت استمرار ظهور مؤشر الانتظار في اللحظة التي التقطت فيها، لكنها لا تعرض Console أو سجلًا يحدد الدالة المتوقفة. كما أن `localhost:8080` عنوان خادم محلي على الجهاز، وليس دليلًا على أن النسخة العامة منشورة أو أن الهاتف يشغّل أحدث ملف ZIP.

## 2. أدلة Supabase الجديدة — قراءة فقط

المشروع `cvoicturjwrzqnqufjwu` كان `ACTIVE_HEALTHY` وقت الفحص. أُعيد فحص gateway/Auth logs ووظيفة `v54-auth` دون أي تعديل.

- سجل متصفح Chrome المكتبي (User-Agent Linux/X11) في نافذة 07:25–07:30 UTC أظهر password grant HTTP 200، و`/auth/v1/user` HTTP 200، و`owner_access` HTTP 200.
- في المتصفح المكتبي نفسه ظهر طلبان HTTP 400 قديمان إلى `points_redemptions` باستعلام يطلب العمود `points`، وإلى جدول `private_ratings` غير الموجود. تكرار هذه الطلبات لا يثبت وجود مستمع دخول مكرر؛ إنها طلبات لوحة/تحميل بيانات.
- هذه الطلبات المكتبية ليست من نفس User-Agent الخاص بهاتف Android في الصور. سجلات Android المتاحة توقفت عند 06:56 UTC، ولم يظهر طلب هاتف مطابق لوقت الصور في نافذة الفحص الجديدة. لذلك لا أنسب أخطاء Linux/X11 إلى الصورتين.
- لم تظهر أي استدعاءات إلى `v54-auth` في آخر ساعتين؛ وظيفة HMAC التجريبية لا تدخل في مسار المالك.
- سجل `owner_offline_credentials` يحتوي صفًا واحدًا وiterations=180000 و`must_change=false` حسب قراءة البيانات الوصفية فقط. لم أقرأ salt أو verifier أو أي كلمة مرور.

## 3. ما ثبت في الكود قبل التعديل

- دخول المالك السحابي يستخدم Supabase Auth password grant مباشرة، ثم يتحقق من `/auth/v1/user` ثم `owner_access`، ولا يستدعي `v54-auth`.
- نموذج دخول المالك السحابي محمي بقفل `single-flight` ومهلات لطلبات الشبكة وقراءة الرد واعتماد جلسة SDK.
- تحقق كلمة المرور المحلية يستخدم PBKDF2 من بيانات هذا الجهاز، ولا يستدعي Supabase أو `fetch` داخل `offlineLogin`، وله مهلة 12 ثانية.
- بعد قبول الدخول المحلي كان غلاف `switchTab` يشغّل محمّل بيانات المالك السحابي أيضًا، لأن شرط الصلاحية الداخلي يسمح بدور المالك المحلي. هذا يخلط وضع Offline بقراءات Cloud، ولو أن استدعاء المحمّل غير متزامن.
- سجلات المحاولات المكتبية تضمنت مسارات قديمة لا توجد في `index.html` داخل نقطة الحفظ الحالية؛ ملف 3C الحالي يستخدم `points_redeemed` وجدول `reviews`. هذا مؤشر على تشغيل نسخة/مجلد مختلف في المتصفح المكتبي، وليس إثباتًا بأن الهاتف يشغّل الملف الجديد.

## 4. التعديلات المحلية في هذه النقطة

**الملف المعدل:** `index.html`  
**ملف الاختبارات المعدل:** `tests/owner-auth-integration-static.test.js`

1. أضيف معرّف بناء غير سري في `<meta>` و`window.__ASEEL_BUILD_ID__`، ورسالة Console واحدة عند تحميل الملف:
   `[ASEEL build] {checkpoint: "PART-3C-OWNER-AUTH-FLOW-DIAGNOSTICS-2", ownerAuthDiagnostics: true}`
2. في الدخول السحابي، تتغير رسالة الواجهة مباشرة بعد نجاح password grant، ثم بعد تأكيد Auth user، ثم بعد نجاح `owner_access`، بحيث لا تبقى رسالة البداية مضللة أثناء كل المراحل.
3. أضيفت مراحل Console آمنة للدخول المحلي: `started`, `credential_loaded`, `verification_started`, `verification_completed`, `verification_timeout`, `dashboard_route_start`, `dashboard_route_confirmed`, `failed`. لا تسجل كلمة المرور أو salt أو verifier أو JWT أو access/refresh token.
4. تم منع غلاف التنقل الرئيسي من تشغيل V24 Cloud Owner Loader عند الدخول المحلي `window.v45OfflineOwnerMode===true`. يظل الدخول المحلي محليًا عند الانتقال للوحة، ولا ينتظر قراءات Supabase.
5. تم تجنب تحديث حالة الطلبات عبر الشبكة عند فتح تبويب الطلبات والجهاز Offline.
6. بقي مسار الدخول السحابي كما هو: Supabase Auth فقط، ثم `auth/v1/user`، ثم `owner_access`، ثم اعتماد SDK session، ثم الانتقال للوحة. لم يُضف مسار HMAC.

لم أغيّر RLS أو SQL أو Auth settings أو بيانات `owner_offline_credentials` أو أي جدول. لم أنشر Edge Function ولم أرفع الحزمة إلى أي استضافة.

## 5. الاختبارات

| الفحص | النتيجة |
|---|---:|
| `npm run test:v54` | **52 PASS / 0 FAIL / 0 SKIP** |
| كتل JavaScript الداخلية في `index.html` | **37/37 `node --check` PASS** |
| فحوص `node --check` لملفات Runtime المحددة | PASS في الملفات المتاحة |
| اختبار متصفح فعلي بعد التعديل | NOT TESTED — بيئة Playwright منعت فتح الصفحة بخطأ `ERR_BLOCKED_BY_ADMINISTRATOR` |
| دخول حي من الهاتف على هذه النقطة | NOT TESTED — لم أتحكم بجهاز المالك ولم أطلب كلمة المرور |
| Deno TypeScript check | NOT TESTED — Deno غير متوفر |

الاختبارات Static/Node وSyntax ولا تثبت وحدها نجاح رحلة الدخول على هاتف فعلي.

## 6. كيف يحدد المالك الملف الذي يشغله الهاتف؟

1. لا تشغّل من مجلد النسخة القديمة. فك ZIP الجديد في مجلد جديد منفصل.
2. أوقف خادم `localhost:8080` القديم، ثم شغّل خادمًا محليًا من جذر المجلد الجديد الذي يحتوي `index.html`.
3. افتح التطبيق في نافذة خاصة أو أعد تحميل الصفحة بعد إيقاف الخادم القديم. يجب أن ترى في Console:
   `[ASEEL build] {checkpoint: "PART-3C-OWNER-AUTH-FLOW-DIAGNOSTICS-2", ownerAuthDiagnostics: true}`
4. إن لم تظهر رسالة البناء هذه، فالمتصفح لا يشغّل ملف `index.html` من نقطة الحفظ الجديدة. لا تدخل كلمة المرور قبل التأكد من تطابق معرّف البناء.
5. اختبر مسارًا واحدًا في كل مرة. لا ترسل كلمة المرور أو صور الحقول أو بيانات Storage/Network.

### آخر رسائل Console المتوقعة

**السحابي:**
- `[V50 owner login]` مع `event: "password_grant_confirmed"`
- ثم `event: "verified"`
- ثم `event: "owner_role_confirmed"`
- ثم `event: "dashboard_route_confirmed"`
- وأخيرًا `event: "complete"`

**المحلي:**
- `[V49 offline owner]` مع `event: "credential_loaded"`
- ثم `event: "verification_started"`
- ثم `event: "verification_completed", valid: true`
- ثم `event: "dashboard_route_start"`
- وأخيرًا `event: "dashboard_route_confirmed"`

أرسل فقط آخر 2–4 رسائل التي تبدأ بهذه البادئات بعد حذف أي بيانات شخصية تظهر تلقائيًا. لا تنسخ Authorization أو JWT أو محتوى Local Storage.

## 7. حالة المشروع والحدود

- دخول المالك: **PARTIALLY REPAIRED / LIVE NOT TESTED**.
- دخول المالك السحابي: سجل المحاولة المكتبية السابقة نجح في Auth و`owner_access`، لكن لم يثبت نجاحه من هاتف المالك مع الحزمة الجديدة.
- دخول المالك المحلي: الكود أصبح يمنع Cloud Loader في وضع Offline؛ الاختبار الحي على الجهاز غير منفذ.
- بريد العميل الحقيقي: اختياري في UI/Runtime/Edge/RPC كما في النقاط السابقة.
- العامل التجريبي: مؤجل تمامًا لنهاية المشروع وبيد المالك؛ لم تنشأ أي صفوف أو حسابات أو دعوات جديدة.
- لا SQL 07/08/09 ولا تغييرات schema أو data أو Auth settings.
- لا GitHub push ولا Vercel/Cloudflare deploy ولا APK.

## 8. الخطوة التالية

ابدأ من ZIP هذا فقط. أولًا تحقق من معرّف البناء على `localhost:8080`. بعد ذلك نفّذ اختبار دخول سحابي منفردًا، ثم اختبار Offline منفردًا، وسجّل آخر مرحلة آمنة من Console. لا تفتح مهام المرحلة 4 أو تنشئ العامل قبل إغلاق قبول دخول المالك ولوحته.
