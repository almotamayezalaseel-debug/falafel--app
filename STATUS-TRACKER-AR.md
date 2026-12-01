# سجل الحالة التنفيذي — V54 / المرحلة 3C — إصلاح Online/Offline بمهلة 5 ثوانٍ

**التحديث:** 29 نوفمبر 2026 — منع تعليق الدخول السحابي والمحلي، ومنع المزامنة السحابية الخلفية في الجلسة المحلية.  
**أحدث نقطة:** `PART-3C-CLOUD-OFFLINE-5S-NONBLOCKING-CHECKPOINT.zip`

## الحالة الحالية المختصرة

| البند | الحالة | التوضيح |
|---|---|---|
| اختبارات المشروع | **59 PASS / 0 FAIL / 0 SKIP** | `npm run test:v54` بعد آخر التعديلات |
| مهلة دخول المالك Online | PASS (static) | deadline إجمالي 5 ثوانٍ عبر Auth + user + owner_access + اعتماد الجلسة |
| الرجوع والإغلاق | PASS (static) | الأزرار تبقى قابلة للنقر، وتلغي المحاولة |
| الانتقال عند غياب الإنترنت | PASS (static) | لا يبدأ طلب السحابة، ينتقل إلى نموذج Offline |
| استقلال جلسة المالك Offline | PASS (static) | حظر استعادة الجلسة وowner_access وmetrics وqueue sync بالخلفية |
| Customer V54 timeout | PASS (static) | deadline إجمالي 5 ثوانٍ يشمل Edge وقراءة الرد واعتماد الجلسة وملف العميل |
| البريد الاختياري للعميل | PASS (static/contract) | لا `required` في واجهة العميل؛ لا Migration مطلوبة |
| متصفح Android/سطح المكتب حي بعد الإصلاح | NOT TESTED | لا نطلب Console أو كلمة مرور؛ يحتاج اختبار واجهة آمن قبل إعلان PASS |
| Supabase database/schema/Auth settings | UNCHANGED | لا كتابة أو migrations أو تغييرات إعدادات في هذه المرحلة |
| Edge Functions | UNCHANGED | لا deploy ولا تعديل لـv54-auth أو v54-customer-phone-auth |
| عامل تجريبي | NOT CREATED | مؤجل إلى نهاية المشروع وبيد المالك |
| GitHub/Vercel/Cloudflare/APK | NOT DEPLOYED | يتطلب موافقة مستقلة |

## السبب الجذري في النسخ السابقة

- الرمز الخاطئ كان ينهي المحاولة مبكرًا؛ الرمز الصحيح ينتقل إلى Auth user verification وowner_access واعتماد الجلسة وتحميل اللوحة، وبعض عمليات الشبكة لم تشمل قراءة جسم الرد داخل Timeout.
- الدخول المحلي كان يتحقق عبر PBKDF2 محليًا، لكنه بعد الدخول يطلق مهام استعادة ومزامنة سحابية تلقائية. كان هناك أيضًا مؤقت 30 ثانية يستدعي استعادة السحابة عند تفعيل offlineOwnerMode.
- Customer V54 كانت تستخدم invoke من SDK دون AbortSignal صريح لطلب Edge.

## التغييرات المحلية في هذه النقطة

- `index.html`: 5-second global owner cloud deadline، abort عند الرجوع/الإغلاق، مسار سريع إلى Offline إذا `navigator.onLine=false` أو فشل الاتصال، منع cloud resume/metrics/queue في جلسة Offline، إبطال أي استعادة Cloud سابقة عند دخول Offline، REST response-body timeout، build marker جديد.
- `V54_CUSTOMER_PHONE_AUTH_RUNTIME.js`: fetch لبوابة Edge مع 5-second AbortController، وtimeout لاعتماد الجلسة وتحميل profile.
- `tests/owner-auth-integration-static.test.js`: assertions للمسارين وBack/Close والمزامنة الخلفية.
- `tests/v54-integration-static.test.js`: assertions للمهلة والبريد الاختياري.

## 1. الحالة التنفيذية

| البند | النتيجة | الدليل |
|---|---|---|
| ZIP مصدر 3A | PASS | SHA-256 مطابق: `dcdd50101f464c43e2dcc47b5f6cf31d0a25065305474a65570ba2085b04a514` |
| ZIP نقطة 3B السابقة | PASS | SHA-256: `b4843acbbca31cde8dd4515a9283b9ee533938c63cc7a3b569f0a340cf1e0031` |
| ZIP نقطة التسليم الجديدة | جارٍ الإنشاء | سلامة الأرشيف والبصمة تثبتان بعد التعبئة |
| SQL 07 | سابقًا متحقق | لا يعاد تطبيقه |
| SQL 08 | مطبق ومسجل | `20261128235554` |
| SQL 09 | مطبق ومسجل | `20261128235705` |
| مشروع Supabase | ACTIVE_HEALTHY | `cvoicturjwrzqnqufjwu`, PostgreSQL 17.11.0.018 |
| وظيفة `v54-auth` | ACTIVE v1 | ظهرت الآن في Edge list، `verify_jwt=true`، بصمة المصدر موثقة في سجل السحابة؛ ليست الوظيفة المعتمدة |
| وظيفة `v54-customer-phone-auth` | PASS — منشورة | ACTIVE v1؛ `verify_jwt=false`؛ import map مفعّل؛ Remote bundle SHA: `639b1d57cc8d35e5bd9241d600c800fb475cd735b17923268b5a9f08a6e3550e` |
| `V54_AUTH_HMAC_SECRET` | OWNER CONFIRMED | المالك أكد وجود الاسم في Dashboard؛ القيمة لم تُقرأ ولم تُشارك |
| `V54_ALLOWED_ORIGINS` | OWNER CONFIRMED | المالك أكد وجود الاسم في Dashboard؛ القيمة لم تُقرأ ولم تُشارك |
| Origin Vercel | محدد | `https://falafel-app.vercel.app` من نقطة العمل السابقة |
| Origin Cloudflare | مقدّم من المالك، غير متحقق حيًا | `https://falafel-app.aseel775783325.workers.dev` |
| حساب عميل اختبار مستقل | NOT CREATED | الرقم السابق كان رقم التواصل الرسمي؛ لا تستخدمه. لا يوجد حساب عميل اختبار حي حتى الآن |
| نشر الوظيفة الحقيقية | PASS | استجابة نشر Supabase: ACTIVE v1، ID `3df0aec4-e858-4918-81cc-8d808c586c46` |
| تشغيل HTTP/CORS | BLOCKED | DNS lookup failed من بيئة التنفيذ؛ ولم تظهر سجلات استدعاء للوظيفة بعد النشر |
| اختبارات المصادقة الحية | BLOCKED | لا يوجد رقم test مستقل محدد أو حساب اختبار معتمد حتى الآن |
| Cloudflare/GitHub/Vercel | لم تتغير | سجل المالك/الصورة فقط؛ لا نشر أو تعديل من هذه الجلسة |

## 2. مراجعة وظيفة `v54-auth` التي ظهرت بعد نقطة 3B السابقة

- الاسم: `v54-auth`، الإصدار 1، `ACTIVE`.
- `verify_jwt=true`.
- SHA-256 للمصدر الذي أعادته Supabase: `45d3a74c2131db6d016b5a3f33739bc8038ea3709f64b1affe2d126e4c757cfe`.
- المصدر يقرأ HMAC secret بقيمة فارغة بديلة ولا يفرض allowlist Origin (وقد يرجع إلى wildcard إذا لم تكن Origins مضبوطة)، ويعيد payload الطلب في `received`، ولا يتضمن مسارات التسجيل/الدخول/الملف الشخصي/الاستعادة/الأدوار/rate limit في تطبيق V54.
- الحكم: وظيفة تجريبية/مساعدة وليست صالحة كجسر مصادقة إنتاجي. تُترك دون تعديل أو حذف، ولا يربط بها التطبيق.
- استعلام سجلات آخر 24 ساعة لم يُرجع صفوفًا تطابق `v54-auth` في شروط المسار/المعرف المستخدمة؛ لا نعتبر ذلك اختبارًا وظيفيًا.

## 3. خط الأساس الحالي — قراءة فقط

| الجدول | العدد |
|---|---:|
| customers | 1 |
| workers | 2 |
| orders | 0 |
| points_redemptions | 0 |
| points_ledger | 0 |
| customer_auth_attempts_v54 | 0 |
| customer_recovery_codes_v54 | 0 |
| customer_auth_link_requests_v54 | 0 |
| number_registry_v41 | 3 |

لم تُنفذ كتابة في قاعدة البيانات في هذه المتابعة.

## 4. اختبارات محلية أعيد تشغيلها

| الفحص | النتيجة |
|---|---|
| `npm run test:v54` | 33 PASS / 0 FAIL / 0 SKIP |
| 36 كتل JavaScript inline غير فارغة في `index.html` | 36/36 `node --check` PASS |
| `V54_CUSTOMER_PHONE_AUTH_RUNTIME.js` | PASS |
| `V53_WORKER_AUTH_RUNTIME.js` | PASS |
| `V53_WORKER_OWNER_RUNTIME.js` | PASS |
| `V53_WORKER_ORDERS_RUNTIME.js` | PASS |
| `supabase/functions/v54-customer-phone-auth/core.js` | PASS |
| Deno check | NOT TESTED — Deno غير مثبت |
| TypeScript transpile في هذه المتابعة | NOT TESTED — حزمة TypeScript غير متوفرة في البيئة الحالية |
| HTTP/CORS preflight عبر curl | BLOCKED — تعذر حل اسم النطاق DNS من بيئة التنفيذ |
| ZIP integrity للنقطة الجديدة | سيُثبت في Manifest بعد إنشاء الحزمة |

## 5. بيانات المنصات التي أبلغ عنها المالك

- GitHub مربوط بـVercel وCloudflare؛ المالك يقول إن المستودع يحتوي `index.html` فقط. لم نتحقق من المستودع مباشرة.
- Vercel: `https://falafel-app.vercel.app`.
- Cloudflare Worker: `https://falafel-app.aseel775783325.workers.dev`؛ المالك يريد Cloudflare كاستضافة أساسية عند الإصدار النهائي.
- لا نشر الآن. ملف HTML في ZIP يعتمد على ملفات أصلية/runtime/manifest/icons/service workers خارج HTML؛ رفع HTML وحده غير كافٍ.

## 6. بوابات فتح 3B

1. المالك يؤكد من Dashboard أن `V54_AUTH_HMAC_SECRET` و`V54_ALLOWED_ORIGINS` موجودان؛ لا يرسل القيم.
2. بعد التحقق من أن Cloudflare سيعرض التطبيق فعلًا، يحدد Origin النهائي بدقة؛ يمكن أن يحتوي Vercel وCloudflare معًا مفصولين بفاصلة، دون wildcard.
3. رقم هاتف test مستقل غير مرتبط بأي سجل حقيقي، وموافقة على إنشاء Auth user/Customer test.
4. نشر `v54-customer-phone-auth` فقط، لا `v54-auth`، مع `verify_jwt=false` بعد مراجعة جميع الملفات والـsecrets.
5. اختبارات حية مستقلة ومقارنة أعداد البيانات بعد الاختبارات.

## 7. تحديث النشر — 29 نوفمبر 2026، 06:47:59 بتوقيت آسيا/عدن

- نشرنا الوظيفة الصحيحة التي يستدعيها التطبيق: `v54-customer-phone-auth`.
- الحالة من Supabase: `ACTIVE`، الإصدار `1`، `verify_jwt=false`، `import_map=true`.
- Edge Function ID: `3df0aec4-e858-4918-81cc-8d808c586c46`.
- Remote bundle SHA-256 الذي أعادته Supabase: `639b1d57cc8d35e5bd9241d600c800fb475cd735b17923268b5a9f08a6e3550e`.
- الملفات المضمنة: `index.ts`, `core.js`, `deno.json`.
- فحص `get_edge_function` أعاد الملفات الثلاثة؛ وجود فحوص secrets، التسجيل/الدخول/الاستعادة، وفحص Origins دون wildcard مؤكد من المصدر المسترجع.
- `v54-auth` بقيت دون تعديل: ACTIVE v1، `verify_jwt=true`، وبصمتها السابقة لم تتغير بحسب قائمة الوظائف.
- `verify_jwt=false` مضبوط لهذه الوظيفة العامة فقط لأن التسجيل/الدخول يبدأ قبل JWT؛ الأوامر التي تتطلب جلسة/مالك تتحقق من Bearer JWT داخل المعالج.
- لم ينفذ أي استدعاء HTTP. `curl` لم يستطع حل نطاق Supabase بسبب DNS، وفتح URL من أداة الويب غير متاح. سجل Edge query للـpath الجديد أعاد 0 صفوف. النشر PASS، التشغيل الحي NOT TESTED/BLOCKED.
- لا تغييرات في Auth settings أو SQL أو GitHub أو Vercel أو Cloudflare أو APK.
- خط أساس البيانات بعد النشر مطابق لما قبله: customers=1, workers=2, orders=0, points_redemptions=0, points_ledger=0, auth_attempts=0, recovery_codes=0, auth_link_requests=0, number_registry=3.

**قرار الاسم:** لم نستبدل `v54-auth`؛ التطبيق يستدعي صراحة `v54-customer-phone-auth`، وهي الوظيفة المحددة في المصدر وخارطة العمل. استبدال slug التجريبي لن يخدم الاستدعاء الحالي، وسيغير وظيفة أخرى بلا داعٍ.


## 8. فحص رقم الاختبار الذي أرسله المالك — قراءة فقط

- أرسل المالك رقمًا مرشحًا واسمًا لملف الاختبار. لا نكرر البيانات الشخصية الخام في هذا التقرير أو في سجلات الاختبار.
- استعلامات القراءة فقط أعادت: `v54_find_customer_by_normalized_phone` = `not_found`، و`v54_find_worker_by_normalized_phone` = `not_found`، و`v54_is_worker_phone` = `false`.
- فحص `auth.users` في `raw_user_meta_data` و`raw_app_meta_data` أعاد 0 تطابقات لرقم الهاتف، و0 حسابات مالك بتطابق metadata.
- تنبيه خصوصية/صلاحية: الرقم نفسه هو رقم التواصل الرسمي للمطعم كما ورد سابقًا في بيانات المشروع. عدم ظهوره في جداول العملاء/العمال أو metadata لا يثبت أنه ليس رقمًا تشغيليًا أو رقمًا يستخدمه المالك خارج هذه الجداول. لم يُنشأ حساب إلى أن يؤكد المالك أنه مخصص للاختبار ولا يمثل حساب المالك أو موظفًا أو عميلًا حقيقيًا.
- محاولة اتصال مباشرة بـHTTP `OPTIONS` على الوظيفة المنشورة فشلت قبل الاتصال بسبب `curl: (6) Could not resolve host`؛ لذلك CORS وبدء Edge runtime ما زالا `BLOCKED/NOT TESTED`. لم يُرسل أي POST تسجيل ولم تُنشأ صفوف.
- فحص سجلات Edge للـpath `v54-customer-phone-auth` أعاد 0 invocations.
- إعادة تشغيل الاختبارات المحلية: `node --test tests/v54-phone-auth-core.test.js tests/v54-integration-static.test.js` = 33 PASS / 0 FAIL / 0 SKIP.

**قرار:** لا ننشئ حساب الاختبار بهذا الرقم حتى يرد تأكيد صريح بأنه مخصص للاختبار فقط، وأنه لا يمثل رقم المالك أو رقم اتصال تشغيلي. ولا نستخدم أي بيانات عملاء/عمال حقيقية.

## تحديث الحالة — عامل الاختبار والفرع الرئيسي — 29 نوفمبر 2026

| البند | الحالة | الدليل/التفصيل |
|---|---|---|
| رقم العامل الاختباري | PASS (READ ONLY) | فحوص تكرار العميل/العامل/Auth metadata لم تجد تطابقًا وقت القراءة؛ القيمة الكاملة تحفظ خارج ملفات الواجهة والتقارير العامة |
| الفرع الرئيسي «شارع مجاهد» | PASS | `branches_v22` active=true؛ ID `a2200000-0000-4000-8000-000000000001` |
| `owner_create_worker_v53` | BLOCKED | الإجراء يشترط `auth.uid()` و`is_app_owner()`؛ لا توجد جلسة Owner JWT متاحة في أداة التنفيذ |
| سجل عامل جديد | NOT CREATED | لم يتم INSERT مباشر أو تجاوز Owner guard |
| تسجيل Auth للعامل | BLOCKED | مسار الواجهة الحالي يطلب بريدًا فعليًا ويستخدم `auth.signUp`، خلاف قرار الهاتف + كلمة المرور والبريد الاختياري |
| فرض تغيير كلمة المرور الأولى | FAIL (source finding) | `claim_worker_account_v53` الحالي يضبط `must_change_password=false` بعد claim رغم أن الإنشاء يضبطه true؛ يجب إصلاحه في 3C قبل اعتماد العامل |
| العاملان السابقان | UNCHANGED | عاملان اختبار قديمان غير نشطين وغير مربوطين بحساب Auth؛ لم يُعد استخدامهما |
| البيانات العامة | UNCHANGED | customers=1, workers=2, orders=0, redemptions=0, points_ledger=0, attempts=0, recovery_codes=0, link_requests=0, number_registry=3, auth.users=3 |
| اختبارات محلية | PASS | `npm run test:v54`: 33/33؛ inline JavaScript 36/36؛ worker/customer/owner runtime syntax PASS |
| HTTP / CORS / تسجيل حي | BLOCKED / NOT TESTED | تعذر DNS في بيئة الفحص؛ لم يصل طلب إلى الوظيفة ولم ينشأ حساب Auth |
| migrations / Auth settings | UNCHANGED | لا SQL مطبق في هذه المتابعة ولا تعديل Auth settings |
| Vercel / Cloudflare / GitHub / APK | UNCHANGED | لا نشر ولا push |

### إجراء المالك اللازم

بعد تسجيل دخول المالك في التطبيق، افتح لوحة المالك > سجل العمال والفروع، وأدخل بيانات عامل الاختبار، واختر «شارع مجاهد»، واضغط حفظ. الإجراء يصدر Worker Code ورمز تفعيل لمرة واحدة. احتفظ برمز التفعيل بعيدًا عن المحادثات العامة. ينشئ هذا سجلًا غير نشط فقط؛ لا تفعّل Auth للعامل حتى إصلاح تدفق الهاتف/كلمة المرور وفرض تغيير كلمة المرور في 3C.

**تنبيه خصوصية:** الأرقام نفسها الموجودة في هاتف الاختبار تظهر ضمن Cloudflare hostname الحالي `aseel775783325.workers.dev`. لم ندرج رقم الهاتف كحقل في الموقع أو التقارير العامة. إذا كان شرط الإخفاء مطلقًا، يلزم نطاق مخصص أو رقم بديل؛ لا تغير إعداد Cloudflare دون موافقة المالك.


## قرار المالك الأحدث — أولوية دخول المالك وتأجيل العامل (29 نوفمبر 2026)

**هذا القرار ينسخ أي إجراء سابق يطلب إنشاء العامل الآن أو في بداية 3C.**

- المالك لا يستطيع استخدام التطبيق حاليًا لأن دخول المالك ولوحة التحكم لم تثبتا العمل في الإصدارات السابقة. أولوية المطور الأولى هي إصلاح دخول المالك السحابي ولوحته والتحقق من JWT وrole routing وإعادة فتح التطبيق والخروج. لا يطلب من المالك تجربة التطبيق قبل إصلاحه.
- إنشاء العامل التجريبي مؤجل إلى نهاية المشروع بعد اكتمال وظائف التطبيق واختبارات القبول. لا تنشئ Worker row أو Auth user أو invite code الآن. لا تستخدم بيانات العامل التجريبي السابقة ولا كلمة المرور. المالك نفسه ينشئ العامل من لوحة التحكم الجاهزة في النهاية.
- تم تعديل `index.html` لإبقاء `v45-customer-email.required=false` عند تحميل الصفحة، وإبقاء hidden Auth alias غير إلزامي، مع تغيير placeholder إلى «بريد التواصل (اختياري)». تم تعديل نص runtime العميل أيضًا.
- Edge V54 وRPC `v54_create_customer_profile` كانتا تدعمان البريد الفارغ/NULL بالفعل. العمود `customers.email` وعمود `customer_auth_link_requests_v54.proposed_email` قابلان لـNULL؛ لا SQL migration مطلوب لجعل بريد العميل اختياريًا.
- اكتشاف مؤجل للعامل: `V53_WORKER_AUTH_RUNTIME.js` ما زال يطلب بريدًا حقيقيًا ويستعمل `auth.signUp({email})`; و`claim_worker_account_v53` يضبط `must_change_password=false` بعد claim. يجب بناء worker phone-only server-side وإصلاح فرض تغيير كلمة المرور قبل نهاية المشروع، وعدم إنشاء عامل قبل الإصلاح والقبول.
- الجداول والدوال اللازمة موجودة حسب قراءة information_schema وpg_proc الموثقة في `docs/OWNER-PRIORITY-OPTIONAL-EMAIL-DECISION-AR.md`. لا تغيّر المخطط ولا البيانات.
- الاختبارات بعد تعديل optional-email UI: `npm run test:v54` 33 PASS / 0 FAIL / 0 SKIP؛ inline JS 36/36 PASS؛ ملفات runtime syntax PASS. الاختبار الحي لا يزال BLOCKED/NOT TESTED.
- أحدث Prompt متابعة: `docs/NEXT-PART-3C-OWNER-PRIORITY-CONTINUATION-PROMPT-AR.txt`.


## أحدث حالة — 3C إصلاح جلسة المالك وتشخيص رفض Auth (29 نوفمبر 2026)

| البند | الحالة | الدليل |
|---|---|---|
| فحص كلمة مرور المالك بعد reset | BLOCKED | Auth logs: `/user` HTTP 200 و`user_modified`؛ محاولات `/token` اللاحقة HTTP 400 `invalid_credentials` |
| ربط `owner_access` بمستخدم Auth | PASS — READ ONLY | UID مطابق، role=مالك، البريد مطابق، الحساب confirmed وغير deleted وغير banned وقت الفحص |
| `v54-auth` | NOT RESPONSIBLE / UNCHANGED | المصدر HMAC signature echo؛ لا sign-in/password reset؛ التطبيق لا يستدعيها لمسار دخول المالك |
| إصلاح استعادة جلسة المالك محليًا | PASS — STATIC | حفظ Auth UID، `auth/v1/user` ثم owner_access عند reopen، role gate مرتبط بالـUID، refresh/logout sync |
| مسار owner passkey | PASS — STATIC | تمت إضافة `auth.getUser(access_token)` ومقارنة UID والبريد قبل فتح لوحة المالك |
| اختبارات Node | 39 PASS / 0 FAIL / 0 SKIP | `npm run test:v54` |
| inline JavaScript | PASS | 36/36 كتلة داخلية `node --check`؛ 6 external/empty مستبعدة |
| Deno/Edge TypeScript check | NOT TESTED | Deno غير متوفر |
| متصفح فعلي / password grant على نسخة التعديل | BLOCKED / NOT TESTED | لا تُشارك كلمة المرور؛ Auth logs تبيّن رفض المحاولات المسجلة |
| DB/Auth Settings/Edge | UNCHANGED | قراءة فقط؛ لا SQL ولا migration ولا deploy |
| عامل اختباري | DEFERRED / NOT CREATED | قرار المالك حتى نهاية المشروع وبعد القبول |
| GitHub/Vercel/Cloudflare/APK | UNCHANGED | لا push/deploy/release |

**الملفات البرمجية المعدلة:** `index.html`، وإضافة `tests/owner-auth-integration-static.test.js`. لا تعديل في DB أو runtime أو ملفات Edge المنشورة.

**تنبيه:** نجاح الاستعادة وإعادة ضبط كلمة المرور في سجل Auth لا يعني أن password grant اللاحق نجح؛ سجل `/token` يعرض رفضًا صريحًا. لا تعلن دخول المالك PASS قبل تجربة حقيقية من واجهة HTTPS بنسخة تحتوي الإصلاح محليًا، مع عدم كشف كلمة المرور.


## تحديث حالة — إصلاح تعليق لوحة المالك بعد تحقق Auth — 29 نوفمبر 2026

| البند | الحالة | الدليل/الملاحظة |
|---|---|---|
| Supabase password grant للمحاولات الأحدث | PASS | HTTP 200 في سجلات 06:54:30Z و06:56:33Z |
| Auth `/user` verification | PASS | HTTP 200 |
| قراءة `owner_access` | PASS | HTTP 200؛ الربط والدور صحيحان من القراءة السابقة |
| وظيفة `v54-auth` ضمن دخول المالك | NOT USED | لم تظهر invocations؛ مسار المالك يستخدم Supabase Auth مباشرة |
| محمّل V21 القديم | DEFECT CONFIRMED | يطلب `points` و`private_ratings` غير المتوافقين مع المخطط |
| تحميل V24 بعد الإصلاح المحلي | PASS (static contract) | الأعمدة الفعلية و`Promise.allSettled`، لا اختبار متصفح حي بعد |
| تحميل لوحة المالك مرة واحدة | PASS (static) | `switchTab` يستدعي loader الحالي؛ لا استدعاء ثانٍ من `cloudLogin` |
| قفل إرسال نموذج المالك | PASS (static) | single-flight guard |
| قفل استعادة الجلسة | PASS (static) | single-flight + 15-second throttle |
| مستمعات Auth | PASS (static) | 3 listeners مستقلة؛ مستمع recovery المكرر أزيل، ومعالج V46 أصبح idempotent |
| الدخول المحلي | PASS (static) | local-only، مهلة PBKDF2، route check، لا `closeOwner()` يلغي المحاولة |
| `npm run test:v54` | PASS | 48 PASS / 0 FAIL / 0 SKIP |
| Inline JS | PASS | 36/36 `node --check` |
| Runtime JS | PASS | جميع ملفات Runtime/Core المحددة `node --check` |
| Deno Edge TypeScript | NOT TESTED | Deno غير متوفر |
| Browser/mobile live after fix | NOT TESTED | لم تُنفذ جلسة فعلية على الإصلاح |
| Public deploy | NOT DEPLOYED | لا GitHub/Vercel/Cloudflare/APK |
| DB/Auth/Edge changes | NONE | فحص logs/schema قراءة فقط؛ لا SQL ولا Auth settings ولا deploy |
| Worker creation/testing | DEFERRED | ممنوع حتى نهاية المشروع وبيد المالك |

**Current checkpoint:** `PART-3C-OWNER-DASHBOARD-HANG-FIX-CHECKPOINT.zip`.  
**Diagnostic report:** `docs/PART-3C-OWNER-AUTH-DASHBOARD-HANG-REPAIR-REPORT-AR.md`.  
**Next prompt:** `docs/NEXT-PART-3C-OWNER-DASHBOARD-ROUTE-CONTINUATION-PROMPT-AR.txt`.

### ملاحظة تحديث الأدلة

النتيجة السابقة التي سجلت `400 invalid_credentials` تعود لمحاولات أقدم. لا تزال موثقة كتاريخ، لكن أحدث المحاولات وصلت Auth و`owner_access` بنجاح ثم فشلت بعض استعلامات تحميل لوحة V21. لا تصف الحالة الحالية على أنها رفض كلمة المرور دون دليل أحدث.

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


## أحدث بوابة QA — PART-3C-CLOUD-OFFLINE-5S-NONBLOCKING

- أمر الاختبار: `npm run test:v54` — **59 PASS / 0 FAIL / 0 SKIP**.
- Inline scripts: **37/37 PASS** عبر `node --check`.
- Standalone JavaScript: **11/11 PASS** عبر `node --check` (دون `node_modules` و`.git`).
- Deno/TypeScript Edge check: NOT TESTED إن لم تتوفر Deno.
- دخول المالك Online/Offline وتسجيل العميل على متصفح حقيقي: NOT TESTED إلى الآن. لا تطلب Console أو كلمة مرور من المالك.
- لا تغيير سحابي ولا نشر ولا حسابات اختبار. العامل مؤجل إلى آخر المشروع.
- تقرير الحالة: `docs/PART-3C-CLOUD-OFFLINE-5S-NONBLOCKING-REPAIR-REPORT-AR.md`. Prompt المتابعة: `docs/NEXT-PART-3D-PROFESSIONAL-COMPLETION-CONTINUATION-PROMPT-AR.txt`.


### توضيح 3C الأخير — رحلة العميل ومهلة موحدة

تم توحيد مهلة عميل V54 إلى deadline إجمالي 5 ثوانٍ: يبدأ قبل استدعاء Edge، ويحسب الوقت المتبقي عند اعتماد جلسة Auth وتحميل الملف الشخصي. لا تُمنح كل مرحلة مهلة جديدة منفصلة. فشل الاختبارين الساكنين القديمين كان بسبب assertion يتوقع القيمة الثابتة 5000؛ تم تعديلهما لتأكيد `requestBudget` وأصبحت المجموعة 59/59 PASS. Inline 37/37 وstandalone JS 11/11.
