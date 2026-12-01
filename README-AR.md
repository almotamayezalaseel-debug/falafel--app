# تحديث المرحلة 3F — مزامنة صور المينيو وإعادة فحص المشروع (R2)

**أحدث نقطة تسليم:** `PART-3F-MENU-IMAGE-REALTIME-SYNC-R2-FINAL-QA-CHECKPOINT.zip`  
**سلسلة المصدر:** `PART-3E-ANDROID-BROWSER-BACK-NAVIGATION-CHECKPOINT.zip` ← نقطة 3F السابقة ← هذا التحديث R2.  
**SHA-256 لحزمة المصدر 3E:** `328d42f7e6e3bf6f8b283343f8b2230677b2ba706072affc17c5d719db571340`  
**Build ID:** `PART-3F-MENU-IMAGE-REALTIME-SYNC-R2`  
**Application version:** `53.6-web`  
**Service Worker:** `alaseel-app-shell-v60`


## إعادة تحقق التسليم — 29 نوفمبر 2026 (Asia/Aden)

أُعيد فحص مجلد البناء الذي أُنشئت منه حزمة التسليم النهائية:
- `npm run test:v54`: **109 PASS / 0 FAIL / 0 SKIP**.
- اختبارات الصور/المزامنة ودخول المالك الموجهة: **34 PASS / 0 FAIL / 0 SKIP**.
- كتل JavaScript المضمنة: **36/36 PASS**؛ الملفات المستقلة: **17/17 PASS**.
- TypeScript transpile syntax: **PASS** بلا أخطاء نحوية؛ هذا لا يثبت Deno type-check أو Edge invocation.
- `unzip -t`: PASS، و`index.html` في جذر الأرشيف. SHA-256 في sidecar خارجي.
- محاولة HTTP/DNS إلى Vercel وWorkers.dev وSupabase API تعذرت من بيئة الفحص؛ واجهة المالك الحية ورفع صورة حقيقية على التخزين وجهاز عميل مستقل تظل **NOT TESTED/BLOCKED**.
- لا نشر، ولا كتابة سحابية، ولا رفع/حذف صور حقيقية، ولا تعديل DB/Auth/RLS/Storage/Edge.

## نتائج الاختبارات المحلية الحالية

- `npm run test:v54`: **109 PASS / 0 FAIL / 0 SKIP**.
- اختبارات موجهة للمزامنة والصلاحيات/المحرر: **34 PASS / 0 FAIL** في آخر تشغيل للمجموعة المستهدفة.
- كتل JavaScript المضمنة في `index.html`: **36/36 PASS** باستخدام `node --check`.
- ملفات JavaScript المستقلة في الحزمة: **17/17 PASS** باستخدام `node --check`.
- فحص سلوك Realtime في VM: PASS؛ تغيير صورة/اسم/سعر صنف يحدث على عميل مفتوح، وحذف الصورة يمسح رابط `product-images` القديم مع الحفاظ على الصورة الافتراضية المحلية.
- سلامة ZIP النهائي: `unzip -t` = **PASS** بعد تعبئة النسخة الكاملة؛ ملف SHA-256 منفصل خارج الأرشيف.

## مزامنة صور أصناف المينيو

- مصدر الصورة المعتمد في قاعدة البيانات هو `public.menu_items.image`؛ وليس `image_url`.
- جرى فحص Supabase قراءة فقط: bucket `product-images` موجود وعام القراءة، والكتابة/التحديث/الحذف مقيدة بمستخدم مصادق يطابق `owner_access` ودوره مالك عبر `is_app_owner()`.
- `menu_items` ضمن `supabase_realtime`؛ أضيف `APP_MENU_IMAGE_LIVE_SYNC_V1.js` ليستمع إلى تغييرات الجدول، ويحدّث عناصر المينيو المخزنة محليًا ويعيد رسم القوائم ولوحة المالك المفتوحة.
- عند عودة الاتصال أو إظهار التطبيق بعد تعليق طويل، يحدث جلب مصالحة واحد بدل polling مستمر.
- أصبح `menu_items.image` هو المرجع الحاسم فوق سجلات `product_media` القديمة، لتجنب رجوع صورة سبق حذفها.
- أُصلح مسار المزامنة Offline وزر «مزامنة هذا الصنف فقط» بحيث لا يكتبان مسار صورة محلية افتراضية إلى العمود السحابي عند تعديل الاسم/السعر فقط، ويرسلان `null` صراحةً عند حذف صورة صنف سحابي، ويتحققان من المرجع بعد الحفظ.
- بعد حفظ صورة بديلة، يُنظَّف سجل الوسائط القديم وتُسجل إحالة الوسائط الجديدة؛ وحد 8MiB مطبق على الرفع المباشر وOffline والمسار الجزئي.
- تضاف قراءة تحقق بعد رفع الصورة أو حذفها قبل إعلان نجاح الحفظ. رُفع حد حجم الرفع من جهة العميل إلى 8 MiB بعد الضغط القائم للصورة (1600px / WebP quality 0.82).
- لا يتم نشر صور المينيو عند بقية الأجهزة حتى يؤكد الخادم كتابة المرجع؛ بعد ذلك تتحدث الأجهزة المتصلة عبر Realtime، وتقرأ الأجهزة التي تفتح لاحقًا النسخة السحابية عند التحميل.

## نتيجة فحص التخزين السحابي الفعلي (قراءة فقط)

- bucket `product-images`: موجود، `public=true`، حد الحجم ومجموعة MIME لم يضبطا في إعداد bucket (NULL). حماية المالك تُفرض عبر سياسات `storage.objects`.
- `public.menu_items`: 59 صنفًا؛ 0 صنف لديه قيمة غير فارغة في `image`، و59 بلا مرجع صورة سحابي وقت الفحص. هذا لا يعني أن صور الواجهة المحلية حُذفت؛ بل يعني أن جدول المينيو الحي لا يحوي مراجع Storage في تلك اللحظة.
- `public.product_media`: الجدول موجود وRLS مفعّل، مع قراءة عامة وكتابة مالك فقط؛ لم تكن هناك سجلات صور وقت الفحص، ولا يلزم بثه عبر Realtime لأن `menu_items.image` هو المرجع المعتمد للعرض.
- bucket `owner-content-v46` غير موجود، وجدول `public.owner_section_items_v46` غير موجود. لذلك محرر محتوى/صور الصفحات العامة V46 لا يمكنه المزامنة السحابية الآن. جرى تعديل رسائله ليعرض «محلي فقط» ولا يدّعي نجاحًا سحابيًا.
- `app_public_settings` موجود مع RLS مفعّل دون سياسات RLS؛ صلاحيات SQL الواسعة وحدها لا تجعل الصفوف متاحة مع RLS. لا يغيّر هذا الإصدار الجدول أو سياساته.

## ما بقي غير مختبر / ممنوع حتى موافقة مستقلة

- واجهة دخول المالك الحية ولوحته بعد نشر هذا الإصدار: **NOT TESTED**. رابط Vercel المسجل ورابط Workers.dev لم يمكن حلهما من بيئة الفحص (DNS resolution failed)، ولم يتم النشر. سجلات Auth التاريخية HTTP 200 تثبت المحاولة السابقة في Backend فقط ولا تثبت واجهة R2.
- Android hardware/browser Back على جهاز فعلي: **NOT TESTED**؛ اختبار المحاكاة فقط.
- Deno/Edge TypeScript: **NOT TESTED**؛ Deno غير مثبت في بيئة الفحص. قائمة وظائف Supabase أظهرت `v54-auth` و`v54-customer-phone-auth` في حالة ACTIVE، لكن لم يُنفّذ invocation حي.
- لم تُرفع أي صورة حقيقية ولم تُحذف أي صورة من السحابة، ولم تُكتب بيانات أعمال أو أصناف حية.
- لم تُنشأ جداول أو Buckets أو سياسات أو Secrets، ولم تُعدّل Supabase DB/Auth/RLS/Edge.
- لا GitHub push ولا Cloudflare/Vercel deploy ولا APK.

## الفحوص السحابية الإضافية

نتائج Supabase Advisors قراءة فقط: لا ملاحظات Health؛ ظهرت ملاحظات أمنية وأداء تستلزم مراجعة واعتمادًا مستقلين قبل أي إصلاح، منها دوال `SECURITY DEFINER` قابلة للاستدعاء لأدوار anon/authenticated، ودوال ذات `search_path` قابل للتغيير، وحماية كلمات المرور المسربة معطلة، وتحذيرات تكرار سياسات RLS وبعض InitPlan والفهارس غير المستخدمة/غير المفهرسة. لم يتم تعطيل/تغيير أي صلاحية أو فهرس أو إعداد مصادقة.

لا تُغلق الملاحظات المستقبلية؛ وتظل ملاحظات المالك مفتوحة حتى يعلن انتهاء سردها. لا يُصدر Release Candidate في هذه المرحلة.

---

# سجل تسليم المرحلة 3E (مرجع تاريخي) — إصلاح زر الرجوع والتحقق الحي

**أحدث ملف:** `PART-3E-ANDROID-BROWSER-BACK-NAVIGATION-CHECKPOINT.zip`  
**مصدر البناء:** حزمة المرحلة 3D `PART-3D-LOCAL-CLOUD-SETTINGS-IMAGES-UNIFIED-WORKER-LOGIN-CHECKPOINT.zip`.  
**معرّف البناء:** `PART-3E-ANDROID-BROWSER-BACK-NAVIGATION-R1`  
**التحديث:** 29 نوفمبر 2026 — استبدال مستمع الخروج القديم بمنسق رجوع موحد، وإضافة زر رجوع لجميع الأقسام بما فيها لوحة المالك، وتحديث Service Worker إلى `alaseel-app-shell-v58`.

**الاختبارات المحلية:** `npm run test:v54` = **94 PASS / 0 FAIL / 0 SKIP**؛ كتل JavaScript المضمنة = **36/36 PASS**؛ ملفات JavaScript المستقلة في المستودع = **15/15 PASS**.  
**اختبار محاكاة التنقل:** PASS، ويغطي تبديل الأقسام والرجوع من Android/browser، وإغلاق القائمة/النافذة أولًا، والرجوع من لوحة المالك، وتأكيد مغادرة التطبيق عند جذر الرئيسية فقط.  
**فحص الدخول السحابي الحي:** سجلات Supabase الفعلية في 29 نوفمبر 2026 أظهرت نجاح `POST /auth/v1/token` ثم `GET /auth/v1/user` ثم `GET /rest/v1/owner_access` وكلها HTTP 200 عند 12:32:46–12:32:48 بتوقيت صنعاء. حالة حساب المالك وربطه بـ`owner_access` صحيحة في القراءة الأخيرة.  
**حدود الاختبار الحي:** هذه الأدلة تثبت أن مسار Auth السحابي على المشروع الحي نجح في المحاولة المسجلة، لكنها لا تثبت تشغيل حزمة 3E على الموقع؛ فالحزمة لم تُنشر، ولم يتم اختبار انتقال واجهة المتصفح إلى لوحة المالك من الإصدار 3E. لا توجد كلمة مرور مالك متاحة للمطور، ولا ينبغي مشاركتها في المحادثة.  
**Deno/Edge TypeScript:** NOT TESTED؛ لم تتغير Edge Functions.

## ما أُصلح في زر الرجوع

- إزالة مستمع `popstate` القديم الذي كان يعرض «هل تريد المغادرة؟» في كل مرة، حتى عند وجود قسم سابق.
- إضافة `APP_BACK_NAVIGATION_V1.js` بعد كل الوحدات القديمة حتى يلتقط آخر نسخة من `switchTab`.
- كل انتقال فعلي بين الأقسام يضيف حالة تاريخ، فيرجع زر Android/Browser إلى القسم السابق.
- عند وجود القائمة الجانبية أو نافذة/حاسبة/إشعارات/نافذة خروج مفتوحة، يغلق الرجوع العنصر العلوي أولًا قبل التنقل.
- لا يظهر تأكيد مغادرة التطبيق إلا عند الرجوع من الرئيسية بعد إغلاق النوافذ وعدم وجود قسم سابق.
- أزرار رجوع موحدة تُضاف للأقسام التي لا تملكها تلقائيًا، بما فيها لوحة المالك والأقسام التي تنشأ ديناميكيًا مثل صفحات العامل.
- تأكيد المغادرة صريح؛ البقاء يغلق التنبيه، والمغادرة تتجاوز سجل الحراسة بدل الرجوع إلى قسم سابق.
- تم تحديث Service Worker إلى v58 وإضافة وحدة التنقل إلى CORE_FILES لإبطال نسخة الواجهة السابقة وتخزين الوحدة اللازمة للتشغيل.

## فحص الدخول الحي

- قراءة Auth logs فقط، دون إرسال كلمة مرور أو إنشاء حساب اختبار.
- في سجل 29 نوفمبر 2026 عند 12:32:46 بتوقيت صنعاء: `POST /auth/v1/token` = 200.
- عند 12:32:47: `GET /auth/v1/user` = 200.
- عند 12:32:48: `GET /rest/v1/owner_access` = 200.
- قراءة `owner_access` أكدت أن الدور مالك، ومعرّف Auth مطابق، والبريد متطابق، والحساب مؤكد وغير محذوف وغير محظور وقت الفحص.
- آخر `last_sign_in_at` ووقت إنشاء أحدث session المسجل كانا 12:32:47 بتوقيت صنعاء. لا نعلن أن واجهة 3E نفسها اختُبرت على الإنتاج؛ لأنها لم تُنشر.
- `v54-auth` لم تكن ضمن مسار Auth المسجل ولا تحتاج إلى استعمالها لتسجيل دخول المالك.

## ما لم يتغير

- لم يحدث أي SQL أو Migration أو تعديل بيانات في Supabase.
- لم تتغير Auth settings أو Edge Functions.
- لم يتم GitHub push أو Vercel/Cloudflare deploy أو APK build.
- لم تتغير أي صورة أو شعار في هذه الجولة؛ جميع الصور والمواد العربية باقية كما هي في 3D. صورة العربة الجديدة وأي مراجعات صور مؤجلة للمحادثة التالية بناءً على طلب المالك.
- لم يُنشأ عامل أو حساب Auth للعامل؛ العامل التجريبي والتفعيل ما زالا مؤجلين إلى نهاية المشروع وبيد المالك.
- بريد التواصل الحقيقي للعميل اختياري.

## الخطوة التالية

اقرأ `docs/PART-3E-ANDROID-BROWSER-BACK-NAVIGATION-REPORT-AR.md` و`docs/PART-3C-OWNER-FEEDBACK-BACK-NAV-SYNC-TRACKER-AR.md` ثم اتبع `NEXT-PART-3F-MENU-IMAGE-LIVE-SYNC-R2-CONTINUATION-AR.txt`. استقبل صورة العربة الجديدة وملاحظات المالك الإضافية في المرحلة التالية، ولا تصدر Release Candidate حتى تُجمع جميع الأخطاء وتُصحح ويوافق المالك على خطة النشر.

---

ملاحظة: بقية محتوى README القديم أدناه مرجع تاريخي للمراحل السابقة. عند التعارض، يُعتمد ملخص 3E هذا وحالة `STATUS-TRACKER-AR.md` في أعلاه.

---

## ابدأ من هنا في المحادثة الجديدة

1. افتح `docs/OWNER-PRIORITY-OPTIONAL-EMAIL-DECISION-AR.md`.
2. اقرأ `docs/STATUS-TRACKER-AR.md` و`docs/PROJECT-ROADMAP-AR.md`.
3. اقرأ `docs/CLOUD-ACCOUNT-STATE-AR-2026-11-29.md` و`docs/ACCESS-AND-APPROVAL-AR.md`.
4. اقرأ `docs/PART-3B-V54-DEPLOYMENT-RESULT-AR.md` و`docs/PART-3B-WORKER-SETUP-BLOCKED-REPORT-AR.md` كمرجع تاريخي، لا كتعليمات لإنشاء عامل الآن.
5. اقرأ `docs/PART-3C-OWNER-AUTH-READONLY-REPAIR-REPORT-AR.md`.
6. اقرأ `docs/PART-3C-CLOUD-OFFLINE-5S-NONBLOCKING-REPAIR-REPORT-AR.md` كمرحلة سابقة.
7. اقرأ `docs/PART-3C-OWNER-AUTH-SESSION-ISOLATION-REPAIR-REPORT-AR.md` و`docs/PART-3C-OWNER-FEEDBACK-BACK-NAV-SYNC-TRACKER-AR.md` باعتبارهما الأحدث.
8. اتبع `docs/NEXT-PART-3D-PROFESSIONAL-COMPLETION-CONTINUATION-PROMPT-AR.txt`. لا تطلب Console من المالك.

## القرار الأحدث والملزم

- **يُؤجَّل إنشاء العامل التجريبي وتفعيله بالكامل.** لا يُنشأ أي صف Worker أو Auth worker account أو دعوة الآن.
- لا يطلب المطور من المالك تسجيل الدخول إلى التطبيق في الوقت الحالي؛ المالك أفاد أن واجهات دخول المالك ولوحته كانت معطلة في الإصدارات السابقة ولم يكتمل التطبيق بعد.
- الأولوية الأولى: إصلاح دخول المالك السحابي، توجيه الدور، استعادة الجلسة، والخروج، ثم اختبار كل وظائف لوحة المالك من خلال الخادم.
- إنشاء العامل التجريبي لا يحدث إلا في نهاية المشروع وبعد نجاح رحلة المالك واختبارات القبول؛ المالك نفسه ينشئ العامل من لوحة التحكم بعد أن تصبح جاهزة.
- البريد الحقيقي للتواصل **اختياري** في تسجيل العميل. تم تعديل الواجهة المحلية وإزالة أي `required=true` من حقل بريد العميل، وتعديل النص إلى «بريد التواصل (اختياري)».
- Edge V54 وRPC قاعدة البيانات تقبل البريد الفارغ/NULL أصلًا، وعمود `customers.email` قابل لـNULL. لا حاجة إلى Migration لتغيير ذلك.
- مسار تسجيل العامل القديم ما زال يفرض بريدًا حقيقيًا، لذلك يبقى غير مستخدم حتى يُعاد بناؤه في 3C ليعمل بالهاتف وكلمة المرور مع بريد تواصل اختياري. لا تكتفِ بحذف شرط التحقق مع إبقاء `auth.signUp({email})`؛ أصلح المسار كاملًا لاحقًا.

## الحالة السحابية المؤكدة

- Supabase project ref: `cvoicturjwrzqnqufjwu`، PostgreSQL `17.11.0.018`، الحالة `ACTIVE_HEALTHY`.
- `v54-customer-phone-auth`: `ACTIVE` v1، `verify_jwt=false`، `import_map=true`، ID `3df0aec4-e858-4918-81cc-8d808c586c46`.
- `v54-auth`: وظيفة تجريبية قديمة `ACTIVE` v1 و`verify_jwt=true`؛ لا تحذفها ولا تستبدلها ولا تربط التطبيق بها.
- المالك أكد وجود `V54_AUTH_HMAC_SECRET` و`V54_ALLOWED_ORIGINS`؛ لا تطلب القيم ولا تضعها في أي ملف.
- لم يجر اختبار دخول حي على نسخة الإصلاح. فحص Auth logs الحالي سجّل نجاح تعديل الحساب ثم رفض محاولات password grant اللاحقة بـ`400 invalid_credentials`؛ لا يُدّعى نجاح الدخول.
- Vercel الحالي: `https://falafel-app.vercel.app`.
- Cloudflare المستهدف للنشر النهائي: `https://falafel-app.aseel775783325.workers.dev`؛ لم يتم النشر إليه.

## مخطط قاعدة البيانات الذي تم التحقق منه قراءة فقط

- `customers.email` موجود وقابل لـNULL.
- `workers` يحتوي أعمدة الهوية والفرع والتفعيل وربط Auth ورمز العامل والدعوة و`must_change_password`؛ لا يحتوي عمود بريد إلكتروني حقيقي.
- `branches_v22` يحتوي `id`, `name`, `type`, `is_active`, `require_branch_selection`, `created_at`, `updated_at`.
- `customer_auth_link_requests_v54.proposed_email` قابل لـNULL.
- جداول محاولات المصادقة والاستعادة والربط V54 موجودة بأعمدتها المطلوبة.
- الدوال `v54_create_customer_profile`, `v54_find_customer_by_normalized_phone`, `v54_find_worker_by_normalized_phone`, `v54_is_worker_phone`, `v54_reserve_customer_auth_attempt`, `v54_finish_customer_auth_attempt`, `owner_create_worker_v53`, `claim_worker_account_v53` موجودة بالتواقيع التي وثقت في تقرير القرار.
- لا تغيير في schema ولا إعادة تطبيق SQL 07/08/09.

## خط أساس القراءة الأخير

`customers=1`, `workers=2`, `orders=0`, `points_redemptions=0`, `points_ledger=0`, `customer_auth_attempts_v54=0`, `customer_recovery_codes_v54=0`, `customer_auth_link_requests_v54=0`, `number_registry_v41=3`, `auth.users=3`.

## اختبارات هذه النقطة

- `npm run test:v54`: 33 PASS / 0 FAIL / 0 SKIP.
- Inline JavaScript في `index.html`: 36/36 `node --check` PASS.
- `V54_CUSTOMER_PHONE_AUTH_RUNTIME.js`: PASS.
- ملفات Worker/Owner/Orders runtime: Syntax PASS فقط؛ لا يعني أن رحلة العامل الوظيفية اعتمدت.
- Deno check: NOT TESTED (Deno غير متوفر).
- HTTP/CORS/Auth live: BLOCKED / NOT TESTED.

## ممنوعات ثابتة

- لا إنشاء عامل تجريبي الآن، ولا إعادة استخدام العاملين القديمين.
- لا SQL 07/08/09 مرة أخرى، ولا حذف/rename tables/columns، ولا Auth settings.
- لا خدمة SMS أو Twilio أو OTP مدفوع.
- لا `service_role` أو HMAC secret في HTML أو ZIP أو GitHub أو متغيرات الواجهة.
- لا GitHub push أو Vercel/Cloudflare deploy أو APK دون موافقة مستقلة.
- لا ترفع `index.html` وحده؛ يلزم رفع كل ملفات التشغيل والأصول عند الإصدار.


## أحدث تحديث — المرحلة 3C / بلاغ رفض دخول المالك — 29 نوفمبر 2026

- فحص Auth logs: استعادة الحساب/التعديل سُجّل HTTP 200، ثم password grant بعد التعديل رُفض بـ`400 invalid_credentials`. لا تكشف السجلات كلمة المرور أو سبب الرفض التفصيلي.
- `owner_access` مربوط بمستخدم Auth نفسه، role=مالك، والبريد مطابق، والحساب مؤكد وغير محذوف وغير محظور وقت القراءة.
- `v54-auth` مجرد HMAC test echo function ولا تنفذ تسجيل الدخول أو reset، ولم يربط بها التطبيق. `v54-customer-phone-auth` وظيفة أخرى للعملاء/الهاتف. كلتاهما بقيتا دون تغيير.
- عُدلت `index.html` محليًا لمعالجة عدم حفظ UID في جلسة المالك الخاصة، وإعادة التحقق من `/auth/v1/user` ثم `owner_access` عند reopen، وربط UI بالـUID الموثق، ومزامنة refresh/logout. أضيف `getUser` لمسار البصمة أيضًا.
- أضيف `tests/owner-auth-integration-static.test.js`. الاختبارات: 39 PASS / 0 FAIL / 0 SKIP. Inline JS: 36/36 PASS. لا يوجد اختبار متصفح حي؛ Deno check غير متاح.
- لم يتم أي تعديل DB/Auth settings/Edge deploy، ولم ينشأ عامل أو Auth user. لا push ولا deploy ولا APK.
- تقرير التشخيص: `docs/PART-3C-OWNER-AUTH-READONLY-REPAIR-REPORT-AR.md`. Prompt التالي: `docs/NEXT-PART-3C-OWNER-AUTH-CONTINUATION-PROMPT-AR.txt`.
- الحالة المُلزمة: كود الجلسة المحلي PASS؛ password grant في Auth BLOCKED؛ دخول لوحة المالك حيًا BLOCKED/NOT TESTED. بريد العميل اختياري، والعامل مؤجل إلى نهاية المشروع.


## أحدث تحديث — بلاغ تعليق لوحة المالك بعد التحقق — 29 نوفمبر 2026

- سجلات المحاولات الأحدث في Supabase أظهرت `POST /auth/v1/token` HTTP 200، و`GET /auth/v1/user` HTTP 200، و`GET /rest/v1/owner_access` HTTP 200؛ لذلك كان التوقف بعد قبول Auth وفحص دور المالك.
- بعد ذلك نجحت قراءات `orders`, `order_items`, `customers`، لكن محمّل V21 القديم أعاد HTTP 400 لأنه طلب `points` بدل `points_redeemed`، وطلب جدول `private_ratings` غير الموجود. المخطط يؤكد `points_redeemed` والجدول `reviews`؛ `feedbacks` منفصل.
- `v54-auth` لم يظهر لها أي استدعاء في سجلات آخر 24 ساعة عند الفحص؛ لا تستدعِها ولا تبدّلها، فهي وظيفة HMAC تجريبية وليست دخول المالك.
- إصلاح محلي في `index.html`: توحيد تحميل لوحة المالك على V24 مرة واحدة، إصلاح المحمّل القديم الاحتياطي، منع double submit، إخفاء تراكبات الدخول دون إلغاء المحاولة، مهلات وسجلات Console آمنة، single-flight لاستعادة الجلسة، وإصلاح مسار الدخول المحلي.
- سجلات `onAuthStateChange`: ثلاثة مستمعات مستقلة فقط (جلسة المالك، استعادة كلمة المرور، FCM). أزيل مستمع V46 المكرر لـ`PASSWORD_RECOVERY`، وأضيف guard يمنع تكرار تثبيت معالج الاستعادة والمؤقت.
- الاختبارات بعد التعديل: `npm run test:v54` = 48 PASS / 0 FAIL / 0 SKIP؛ Inline JS = 36/36 PASS؛ Runtime syntax = PASS. Deno غير متوفر؛ Browser live = NOT TESTED.
- لم يحدث أي تغيير سحابي أو SQL/Auth settings/Edge deploy/DB data، ولا Worker أو حساب اختبار جديد، ولا GitHub/Vercel/Cloudflare/APK deploy.
- الصورة المرفقة أظهرت `localhost:8080`، لذلك هي معاينة محلية وليست دليلًا على نشر النسخة العامة.
- التقرير المعتمد: `docs/PART-3C-OWNER-AUTH-DASHBOARD-HANG-REPAIR-REPORT-AR.md`؛ Prompt التالي: `docs/NEXT-PART-3C-OWNER-DASHBOARD-ROUTE-CONTINUATION-PROMPT-AR.txt`.
- آخر Console المتوقع عند نجاح دخول السحابي: `[V50 owner login] {event: "complete", stage: "complete", elapsed_ms: ...}`. وعند نجاح المحلي: `[V49 offline owner] {event: "dashboard_route_confirmed", stage: "dashboard_route", elapsed_ms: ...}`.
- بريد العميل اختياري، والعامل ما زال مؤجلًا إلى نهاية المشروع وبيد المالك.

## أحدث تحديث — تشخيص أدق لمساري دخول المالك cloud/offline — 29 نوفمبر 2026

- الصور الأخيرة أظهرت شاشة Online وشاشة Offline وكلتاهما تبقيان على رسالة الانتظار. الصور من `localhost:8080` ولا تحتوي Console، لذلك لا تثبت وحدها أي دالة توقفت ولا تثبت أن الملف الجاري تشغيله هو أحدث ZIP.
- سجلات Chrome Linux/X11 في 07:25–07:30 UTC أظهرت نجاح Auth و`owner_access` (200)، وطلبين قديمين 400 إلى `points`/`private_ratings`. هذه ليست سجلات Android المطابقة للصور؛ لم يظهر في آخر نافذة سجل Android متزامن معها. لا تنسب الأخطاء المكتبية للهاتف.
- آخر استعلامات الوظائف لم تُظهر استدعاءً لـ`v54-auth`؛ لا يوجد تعارض HMAC في المسار الذي تستخدمه شاشة المالك.
- تعديل محلي إضافي في `index.html`: build marker واضح `[ASEEL build]` ومعرّف `PART-3C-OWNER-AUTH-FLOW-DIAGNOSTICS-2`، رسائل تقدم متدرجة للدخول السحابي، أحداث محلية آمنة للـPBKDF2 والانتقال، وإيقاف Cloud Owner Loader عند الدخول المحلي Offline لمنع أي انتظار Cloud بعد قبول البصمة المحلية.
- تم منع طلب تحديث حالة الطلبات عبر الشبكة عندما `navigator.onLine` false. لا تغيير في مسار Supabase Auth السحابي.
- الاختبارات الجديدة: `npm run test:v54` = 52 PASS / 0 FAIL / 0 SKIP؛ inline JS 37/37 node --check PASS. Browser/mobile live NOT TESTED؛ Playwright blocked بـ`ERR_BLOCKED_BY_ADMINISTRATOR`.
- لا DB/Auth settings/SQL/Edge/worker/deploy changes. البريد الحقيقي للعميل اختياري؛ العامل ما زال مؤجلًا.
- تقرير التشخيص: `docs/PART-3C-OWNER-AUTH-FLOW-DIAGNOSTICS-REPORT-AR.md`. Prompt التالي: `docs/NEXT-PART-3C-OWNER-AUTH-FLOW-DIAGNOSTICS-CONTINUATION-PROMPT-AR.txt`.
- الخطوة المطلوبة: تشغيل localhost من مجلد ZIP الجديد والتأكد من ظهور build marker قبل إدخال كلمة المرور؛ بعدها يختبر المالك السحابي ثم Offline كل مسار منفردًا ويرسل فقط آخر رسائل Console الآمنة.


## أحدث تحديث — منع الانتظار في Online وOffline — 29 نوفمبر 2026

- المصدر هو نقطة `PART-3C-OWNER-AUTH-FLOW-DIAGNOSTICS-2-CHECKPOINT.zip` فقط.
- تم تحديد السبب: Auth الصحيح يدخل مراحل لاحقة، وبعض طلبات fetch/REST كانت لا تشمل قراءة `response.text()` داخل المهلة. في Offline كانت مهمة استعادة الجلسة والمزامنة الخلفية تحاول الاتصال بـSupabase بعد نجاح التحقق المحلي، مع مؤقت دوري كان يعيد المحاولة كل 30 ثانية.
- دخول المالك Online أصبح له deadline إجمالي 5 ثوانٍ يشمل Auth و`/auth/v1/user` و`owner_access` واعتماد جلسة SDK؛ عند الفشل يعود إلى نموذج الدخول المحلي دون نجاح وهمي. لا طلب Cloud عند `navigator.onLine=false`.
- أزرار رجوع وإغلاق المالك لا تُعطل، وإجراءهما يلغي الطلب.
- Offline local: حُظرت استعادة Auth/owner_access ومزامنة metrics/queue في الجلسة المحلية، وأوقف المؤقت الخلفي عن استدعائها.
- Customer V54: Edge call وقراءة الرد واعتماد الجلسة/تحميل الملف محددة بخمس ثوانٍ، وبريد العميل يبقى اختياريًا.
- `npm run test:v54`: 59 PASS / 0 FAIL / 0 SKIP. Browser/Android live بعد الإصلاح: NOT TESTED. Deno check: NOT TESTED إذا لم تتوفر البيئة.
- لا DB write أو SQL/Auth settings أو Edge deploy أو حسابات اختبار. العامل مؤجل إلى نهاية المشروع.
- أحدث تقرير: `docs/PART-3C-CLOUD-OFFLINE-5S-NONBLOCKING-REPAIR-REPORT-AR.md`. أحدث نص متابعة: `docs/NEXT-PART-3D-PROFESSIONAL-COMPLETION-CONTINUATION-PROMPT-AR.txt`.

## مهلات المالك والعميل والوضع المحلي — نقطة 3C الحالية

- مهلة دخول المالك السحابي واحدة إجمالية: 5 ثوانٍ، تشمل Auth وهوية المستخدم وowner_access واعتماد جلسة SDK. Back/Close يظلان متاحين ويلغيان الطلب. عند عدم الاتصال ينتقل النموذج مباشرة إلى Local Login.
- جلسة المالك المحلية لا تطلق اتصالات Auth/owner_access/metrics/queue في الخلفية، حتى لو عادت الشبكة أثناء بقائها محلية.
- مسار تسجيل/دخول العميل V54 له deadline إجمالي 5 ثوانٍ يشمل طلب Edge وقراءة الرد واعتماد الجلسة وملف العميل. البريد الحقيقي للتواصل اختياري.
- آخر تحقق: 59/59 اختبارات، 37/37 inline JS، 11/11 standalone JS. لا يزال اختبار متصفح/Android حيًا NOT TESTED.


## أحدث تحديث معتمد — إعادة إصلاح استمرار تعليق Online/Offline — 29 نوفمبر 2026

- نقطة المصدر: `PART-3C-CLOUD-OFFLINE-5S-NONBLOCKING-CHECKPOINT.zip` فقط. نقطة الحفظ الجديدة: `PART-3C-OWNER-AUTH-ISOLATION-NONBLOCKING-CHECKPOINT.zip`.
- تم توحيد بوابة منع اتصالات Cloud أثناء نية/جلسة Offline على V22/V24/V31/V41/V46/V47، ومنع استعادة جلسة Auth أو token refresh من تغيير اختيار Offline، وتقليل قراءات `owner_access` وكتابات offline credential المتكررة.
- تم فصل الانتقال إلى لوحة المالك عن سلسلة `switchTab` القديمة، وتأجيل الرسم الثقيل للوحة والمحتوى العميق بعد استجابة معالج الدخول.
- بعد دخول Cloud المؤكد فقط يمكن استئناف مزامنة تغييرات المالك والطوابير؛ عودة الإنترنت وحدها لا تحوّل جلسة Offline إلى Cloud.
- الاختبارات: 81 PASS / 0 FAIL / 0 SKIP؛ 37/37 inline JS؛ 8/8 standalone JS. Android/Browser live: NOT TESTED؛ لا يُدّعى أن دخول المالك أصبح ناجحًا على جهاز فعلي قبل اختبار قبول حي.
- تقرير الإصلاح: `docs/PART-3C-OWNER-AUTH-SESSION-ISOLATION-REPAIR-REPORT-AR.md`. سجل الملاحظات: `docs/PART-3C-OWNER-FEEDBACK-BACK-NAV-SYNC-TRACKER-AR.md`.
- زر الرجوع الفعلي في Android ما زال OPEN/NOT FIXED. المالك سيقدم أخطاء أخرى قبل الإصدار النهائي؛ لا تغلق المشروع ولا تصدر RC قبل جمعها وإصلاحها واختبارها.
