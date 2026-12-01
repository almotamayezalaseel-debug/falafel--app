# بيان البناء — V54 / المرحلة 3C — إصلاح جلسة المالك وتشخيص Auth

## هوية الحزمة

- اسم التسليم الحالي: `PART-3C-OWNER-AUTH-SESSION-RESTORE-CHECKPOINT.zip`.
- المصدر الفعلي: `PART-3B-V54-OWNER-PRIORITY-OPTIONAL-EMAIL-CHECKPOINT.zip` فقط.
- نقطة المصدر الأصلية: `PART-3A-V54-SQL08-SQL09-APPLIED-CHECKPOINT.zip`.
- SHA-256 لنقطة 3A: `dcdd50101f464c43e2dcc47b5f6cf31d0a25065305474a65570ba2085b04a514`.
- نقطة 3B السابقة: `PART-3B-V54-EDGE-AUDIT-BLOCKED-CHECKPOINT.zip`.
- SHA-256 لنقطة 3B السابقة: `b4843acbbca31cde8dd4515a9283b9ee533938c63cc7a3b569f0a340cf1e0031`.
- التاريخ: 29 نوفمبر 2026 — 06:49 Asia/Aden.
- الحالة: **PARTIAL / BLOCKED** — نُشرت الوظيفة الصحيحة؛ لا تزال اختبارات HTTP والمصادقة الحية غير منفذة.
- محتويات المشروع: 72 ملفًا قبل ضغط ZIP، مع الحفاظ على هيكل المسارات والأصول الأصلية وإضافة تقرير النشر.

## المشروع السحابي

- Supabase project ref: `cvoicturjwrzqnqufjwu`.
- PostgreSQL `17.11.0.018` — `ACTIVE_HEALTHY`.
- SQL 08 و09 كما هما؛ لا إعادة تطبيق. SQL 07 لا يعاد تطبيقه.
- Edge Function `v54-auth`: ACTIVE v1، `verify_jwt=true`، ليست وظيفة المصادقة المطلوبة، ولا تعدل أو تحذف الآن.
- Edge Function `v54-customer-phone-auth`: ACTIVE v1، `verify_jwt=false`، `import_map=true`، Function ID `3df0aec4-e858-4918-81cc-8d808c586c46`، Remote bundle SHA `639b1d57cc8d35e5bd9241d600c800fb475cd735b17923268b5a9f08a6e3550e`.
- لا أسرار أو Tokens فعلية داخل الحزمة.

## ما تغير في هذه المتابعة

التغييرات محصورة في وثائق الحالة والمتابعة. لم يتغير كود التطبيق أو runtime أو SQL أو قاعدة البيانات.

- إضافة `docs/CLOUD-ACCOUNT-STATE-AR-2026-11-29.md`.
- تحديث `docs/README-AR.md`.
- تحديث `docs/STATUS-TRACKER-AR.md`.
- تحديث `docs/PROJECT-ROADMAP-AR.md`.
- تحديث `docs/PART-3B-V54-EDGE-AUDIT-AND-STOP-REPORT-AR.md` بإلحاق نتيجة مراجعة الوظيفة `v54-auth` وتصحيح حالة قائمة الوظائف.
- تحديث `docs/ACCESS-AND-APPROVAL-AR.md` لتوضيح الفصل بين Supabase built-in keys والأسرار المخصصة، ومنع نسخ Service Role إلى الواجهة.
- تحديث `docs/NEXT-PART-3B-V54-CONTINUATION-PROMPT-AR.txt`.
- تحديث `tests/V54-PHONE-AUTH-TEST-RESULTS-AR.md` بنتائج إعادة الفحص والحالة الحية.

## بصمات الملفات الأساسية (SHA-256)

| الملف | SHA-256 |
|---|---|
| `index.html` | `e28547044a617861fc4bd21a834fa55dff1f718ca82add72025252c35db29582` |
| `V54_CUSTOMER_PHONE_AUTH_RUNTIME.js` | `aac3bf900724199cde20899b068ec715e370c5df7fdcd1028661f38630e2bbbb` |
| `V53_WORKER_AUTH_RUNTIME.js` | `17517440112225b50b6594e23c33f1bea0afa5f3bfda22a617c49e802ca0f513` |
| `V53_WORKER_OWNER_RUNTIME.js` | `4e9a6b05b47389ee02ab62e3262bb4878cfc46f2421898c537ac8bb7fae3d9b7` |
| `V53_WORKER_ORDERS_RUNTIME.js` | `1a04fe6679598b5db0850eea54961b5553590ab78b0b8ce8a4ad11d558eae715` |
| `supabase/functions/v54-customer-phone-auth/index.ts` | `21a01b31d9d1b0a68a02dd75ca15f2dc13498e13587ed430c49e5bec584f358d` |
| `supabase/functions/v54-customer-phone-auth/core.js` | `d6e9a02f6431d9545fafb25093fe7a4c0630e1b13809a633dd130f6b7aabddbd` |
| `supabase/functions/v54-customer-phone-auth/deno.json` | `364db72bd96d75651408e09a63d316ae5a06607339d8eafd1bd027a823f0da00` |
| `tests/v54-integration-static.test.js` | `013298fc50165b96fc67362f4a7d622b72d4989dcf53064ac25491b6f61d65f6` |
| `tests/v54-phone-auth-core.test.js` | `f2cac19d81ec715c5cdeaf54e361c121406ef39901aeec03e6a9c34553a6f5b4` |

تمت مقارنة ملفات التطبيق الأساسية مع ZIP المرحلة 3B السابق، وكانت الملفات الخمسة الأساسية أعلاه دون تغيير في هذه المتابعة. التغييرات على الوثائق فقط.

## الاختبارات التي أعيد تنفيذها

- `npm run test:v54`: 33 PASS / 0 FAIL / 0 SKIP.
- 36/36 inline classic JavaScript blocks في `index.html`: `node --check` PASS.
- `V54_CUSTOMER_PHONE_AUTH_RUNTIME.js`: PASS.
- `V53_WORKER_AUTH_RUNTIME.js`: PASS.
- `V53_WORKER_OWNER_RUNTIME.js`: PASS.
- `V53_WORKER_ORDERS_RUNTIME.js`: PASS.
- `supabase/functions/v54-customer-phone-auth/core.js`: PASS.
- Deno check: NOT TESTED لأن Deno غير مثبت.
- TypeScript transpile في إعادة الفحص الحالية: NOT TESTED لأن حزمة TypeScript غير متوفرة.
- HTTP/CORS preflight: BLOCKED بسبب DNS من بيئة التنفيذ.
- لا اختبار تسجيل أو دخول حي.

## خط أساس بيانات Supabase — قراءة فقط

customers=1، workers=2، orders=0، points_redemptions=0، points_ledger=0، auth_attempts=0، recovery_codes=0، auth_link_requests=0، number_registry=3.

## GitHub / Vercel / Cloudflare

- المالك أفاد أن GitHub مربوط مع Vercel وCloudflare وأن المستودع يحتوي حاليًا `index.html` فقط؛ لم يتم التحقق من المستودع مباشرة.
- Vercel الحالي: `https://falafel-app.vercel.app`.
- Cloudflare الهدف المفضل للإنتاج: `https://falafel-app.aseel775783325.workers.dev`، بحسب رابط المالك وصورة لوحة التحكم.
- لم تحدث أي عملية push أو build أو deployment.
- يجب رفع المجلد الكامل مع كل الملفات والأصول المشار إليها من HTML، لا `index.html` فقط.
- Cloudflare Workers Free له حدود حصة؛ وworkers.dev موصى به للبدء/الهواية لا للخدمات التجارية الحرجة. يراجع تقرير السحابة الحدود وخيار النطاق/Route.

## ضوابط ثابتة

- لا `service_role` أو HMAC secret في HTML أو ZIP أو GitHub أو Vercel frontend أو Cloudflare static assets.
- لا Auth settings.
- لا تعديل بيانات أو SQL.
- لا نشر Cloudflare/Vercel/APK دون موافقة إصدار مستقلة.
- تم إجراء secret scan: لم يوجد ملف `.env` أو قيمة service_role/HMAC secret فعلية ضمن الحزمة.

## تحديث النشر السحابي

- تم نشر وظيفة `v54-customer-phone-auth` فقط عبر أداة Supabase.
- بقيت `v54-auth` القديمة ACTIVE v1 مع `verify_jwt=true` دون تغيير.
- تحقق من استرجاع الوظيفة المنشورة ووجود `index.ts`, `core.js`, `deno.json`.
- المالك أكد وجود الاسمين السريين؛ لم تُنسخ القيم.
- HTTP/CORS blocked بسبب فشل DNS. لا يوجد حساب test.
- ZIP يتضمن تقرير `docs/PART-3B-V54-DEPLOYMENT-RESULT-AR.md` وتحديثات الحالة والاختبارات والـPrompt.
- لم تتغير ملفات التطبيق أو Runtime أو SQL أو Auth settings أو GitHub/Cloudflare/Vercel.

## بيانات ملف التسليم

- ZIP: `PART-3B-V54-WORKER-ONBOARDING-REVIEW-BLOCKED-CHECKPOINT.zip`
- عدد الملفات قبل الإضافة النهائية للـmanifest: 72
- ZIP integrity: PASS (`testzip` returned None).
- SHA-256 النهائي موثق في رسالة التسليم/ملف sidecar خارج ZIP لتجنب بصمة ذاتية متغيرة.


## إضافة بعد نشر Edge وفحص مرشح الاختبار — 29 نوفمبر 2026

- الوظيفة المنشورة: `v54-customer-phone-auth`، ACTIVE v1، verify_jwt=false، remote bundle SHA موثق في تقرير النشر.
- فحص رقم مرشح للاختبار كان قراءة فقط ولم يجد customer/worker/Auth metadata matches. لا تحفظ البيانات الشخصية الخام في manifest.
- الرقم مطابق لرقم التواصل الرسمي المذكور في بيانات المشروع؛ لا يعتبر مستقلًا قبل تأكيد المالك.
- HTTP OPTIONS blocked بسبب DNS، ولا توجد Edge invocations.
- هذه الحزمة لا تتضمن أسرار HMAC أو service_role أو بيانات دخول الاختبار.


## ملحق Manifest — العامل التجريبي / 29 نوفمبر 2026

- تحديث الحزمة: `PART-3B-V54-WORKER-ONBOARDING-REVIEW-BLOCKED-CHECKPOINT.zip`.
- التغييرات على الوثائق والحالة وخطة الاستكمال فقط؛ لا تعديل في HTML أو runtime أو migrations أو assets.
- أضيف `docs/PART-3B-WORKER-SETUP-BLOCKED-REPORT-AR.md` و`docs/NEXT-PART-3B-WORKER-3C-CONTINUATION-PROMPT-AR.txt`.
- تم فحص رقم عامل اختبار مخصص بالقراءة فقط؛ لا توجد مطابقة في العملاء/العمال/Auth metadata. القيمة الكاملة غير مدرجة في ملفات المشروع.
- الفرع الرئيسي `شارع مجاهد` نشط؛ ID `a2200000-0000-4000-8000-000000000001`.
- لم ينشأ worker row أو Auth user لعدم وجود Owner JWT في جلسة التنفيذ؛ لم يُتجاوز الإجراء الآمن `owner_create_worker_v53`.
- اكتشاف 3C: التسجيل الحالي للعامل يفرض email، والـclaim الحالي يزيل `must_change_password` عند claim؛ يجب إصلاح ذلك قبل التفعيل.
- الاختبارات المحلية أعيد تشغيلها: 33/33 PASS، و36/36 inline JS PASS.
- جميع كلمات المرور ورموز الدعوة والأسرار مستبعدة من ZIP.
- تنبيه خصوصية مضاف: رقم الاختبار يطابق رقميًا الجزء الظاهر في Cloudflare hostname الحالي؛ لا تُعلن أن الرقم غير مكشوف بالكامل قبل اعتماد custom domain أو رقم بديل بموافقة المالك.


## ملحق نقطة حفظ — optional email وقرار تأجيل العامل (29 نوفمبر 2026)

- تم تصحيح الواجهة المحلية: لا يتم ضبط حقل بريد العميل أو Auth alias المخفي كحقل required عند تحميل الصفحة أو تبديل التسجيل/الدخول. placeholder الآن «بريد التواصل (اختياري)».
- تم تحديث `V54_CUSTOMER_PHONE_AUTH_RUNTIME.js` لإزالة العبارة التي قد توحي بأن البريد مطلوب للعامل من حقل بريد العميل.
- تم تعزيز static test ليكشف أي إعادة لـ`required=true` على بريد العميل أو البريد الداخلي المخفي.
- Backend/DB: Edge `normalizeContactEmail` تقبل القيمة الفارغة وتحولها إلى null؛ RPC `v54_create_customer_profile` يطبق nullif ويتحقق من البريد إذا لم يكن null؛ `customers.email` و`customer_auth_link_requests_v54.proposed_email` nullable. لا migration مطلوبة.
- جداول `customers`, `workers`, `branches_v22` وجداول V54 المساندة والدوال الأساسية تم فحصها قراءة فقط. `workers` لا يحتوي email column، وهو متسق مع عدم طلب بريد حقيقي كهوية للعامل.
- لا تغييرات على قاعدة البيانات أو Edge remote أو Auth settings في هذه النقطة. لا Worker/Auth row جديد. لا GitHub push أو Deploy.
- قرار المالك: لا يتم إنشاء عامل الاختبار قبل نهاية المشروع وبعد ثبوت عمل دخول المالك ولوحته واكتمال اختبارات القبول؛ المالك ينشئه من لوحة التحكم في النهاية.
- ملاحظة مؤجلة: worker runtime القديم لا يزال يفرض بريدًا حقيقيًا ويستعمل signUp بالبريد؛ يعاد بناؤه في المرحلة المناسبة إلى phone-only server-side، مع إصلاح `must_change_password` قبل إنشاء أي عامل.
- الاختبارات المحلية بعد التغيير: 33 PASS / 0 FAIL / 0 SKIP؛ 36/36 inline JavaScript checks PASS؛ ملفات runtime syntax PASS.

## بيان الحزمة الأحدث — 29 نوفمبر 2026

- أحدث ZIP: `PART-3B-V54-OWNER-PRIORITY-OPTIONAL-EMAIL-CHECKPOINT.zip`.
- يحتوي 87 مسارًا/ملفًا داخل الأرشيف، بحجم يقارب 7.4 MB.
- أرشيف المشروع سليم عبر `unzip -t`.
- بصمة SHA-256 موجودة في الملف الخارجي `PART-3B-V54-OWNER-PRIORITY-OPTIONAL-EMAIL-CHECKPOINT-SHA256.txt`.
- Prompt المحادثة التالية منفصل قابل للنسخ: `NEXT-PART-3C-OWNER-PRIORITY-CONTINUATION-PROMPT-AR.txt`.


## ملحق Manifest — 3C Owner Auth Session Restore (29 نوفمبر 2026)

- نقطة المصدر: `PART-3B-V54-OWNER-PRIORITY-OPTIONAL-EMAIL-CHECKPOINT.zip` فقط.
- نقطة التسليم الجديدة: `PART-3C-OWNER-AUTH-SESSION-RESTORE-CHECKPOINT.zip`.
- الملفات البرمجية المتغيرة: `index.html` (جلسة المالك/استعادة الجلسة/التحقق من JWT/refresh/logout/passkey)؛ `tests/owner-auth-integration-static.test.js` (اختبارات ساكنة جديدة).
- ملفات التوثيق المحدثة: `README-AR.md`, `OWNER-PRIORITY-OPTIONAL-EMAIL-DECISION-AR.md`, `STATUS-TRACKER-AR.md`, `PROJECT-ROADMAP-AR.md`, هذا البيان، تقرير 3C، Prompt الاستكمال الجديد.
- `npm run test:v54`: 39 PASS / 0 FAIL / 0 SKIP.
- Inline JS: 36/36 `node --check` PASS؛ 6 external/empty blocks skipped.
- Worker/customer runtimes and `v54-customer-phone-auth/core.js`: `node --check` PASS. Deno unavailable: NOT TESTED. Browser integration and owner sign-in live: BLOCKED/NOT TESTED.
- Auth logs read-only: `/user` update HTTP 200 and `user_modified`; password grant `/token` after update HTTP 400 `invalid_credentials`. `owner_access` mapping and active owner role matched Auth UID/email during read.
- No database, Auth settings, Edge remote, GitHub, Vercel, Cloudflare, or APK changes. No worker/customer test user created.
- Customer contact email remains optional; no schema migration.
- No secret, service-role value, password, invite code or token was added to docs or tests.

### بصمات الملفات المتغيرة في 3C

| الملف | SHA-256 |
|---|---|
| `index.html` | `b85074a6f8cfa7813d6355541952059b65640d1aa1f067564ed20a4e6849eec5` |
| `tests/owner-auth-integration-static.test.js` | `1c41278be54aa3f82890349f5fa417a1fbc0e2bcf31e6816145b215af3742c45` |


## ملحق Manifest — إصلاح تعليق لوحة المالك / 29 نوفمبر 2026

- Source: `PART-3C-OWNER-AUTH-SESSION-RESTORE-CHECKPOINT.zip` فقط.
- New checkpoint: `PART-3C-OWNER-DASHBOARD-HANG-FIX-CHECKPOINT.zip`.
- Changed code: `index.html` — single-flight owner password submit, Supabase-only login, safe stage logs, bounded waits, verified dashboard route, hide duplicate overlays without cancelling attempt, single V24 dashboard loader, fixed legacy V21 fallback columns and isolated optional reads, throttle auto-resume, offline login route repair.
- Changed tests: `tests/owner-auth-integration-static.test.js` — owner login/dashboard, V24 schema, and auth-listener ownership contracts (48 total project tests).
- Auth listeners reduced to three distinct registrations: owner session, recovery, and FCM. Removed the duplicate V46 `PASSWORD_RECOVERY` subscription; V46 recovery handler installer now has an idempotency guard.
- Changed docs: README, owner decision, status tracker, roadmap, build manifest, previous owner report addendum, current dashboard hang report, next continuation prompt, checkpoint verification.
- Cloud evidence read-only: recent password grant HTTP 200, `/auth/v1/user` HTTP 200, `/owner_access` HTTP 200; old dashboard loader queries returned HTTP 400 for invalid `points` and missing `private_ratings`.
- Confirmed schema: `points_redemptions.points_redeemed`; `reviews` and `feedbacks` are separate available tables.
- `v54-auth` invocations: none in the checked 24-hour logs; no role in owner login path.
- `npm run test:v54`: 48 PASS / 0 FAIL / 0 SKIP.
- Inline JS: 36/36 `node --check` PASS. Runtime JS/core `node --check` PASS.
- Deno TypeScript: NOT TESTED. Browser live after fix: NOT TESTED. No claims of live app repair.
- No DB/Auth settings/Edge changes, no SQL/migration, no worker/test account, no GitHub push, no Vercel/Cloudflare deployment, no APK.
- Optional customer contact email remains optional. Worker onboarding remains deferred until end of project and owner-led.
- Diagnostic report: `docs/PART-3C-OWNER-AUTH-DASHBOARD-HANG-REPAIR-REPORT-AR.md`.
- Continuation prompt: `docs/NEXT-PART-3C-OWNER-DASHBOARD-ROUTE-CONTINUATION-PROMPT-AR.txt`.

### SHA-256 — الملفات البرمجية/التشخيصية الرئيسية في نقطة الحفظ الحالية

| الملف | SHA-256 |
|---|---|
| `index.html` | `948da3b38b1abb59d9853104e9e8fccbe6b16e128e4485fb7a61c48571e741fa` |
| `tests/owner-auth-integration-static.test.js` | `c54073cdae863e7f298b0f94151caeb23d3d8003c660accefebccdd10c53c344` |
| `docs/PART-3C-OWNER-AUTH-DASHBOARD-HANG-REPAIR-REPORT-AR.md` | `53ab814b80fa68bb1fc6b9620080d845020c0e5f9344c40049b5ed6d0e3e1a62` |
| `docs/NEXT-PART-3C-OWNER-DASHBOARD-ROUTE-CONTINUATION-PROMPT-AR.txt` | `f2be08d924b66599687a245cd82346c9a8343e725eb6949b8f1d321c03d0bac7` |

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

### SHA-256 — نقطة الحفظ `PART-3C-OWNER-AUTH-FLOW-DIAGNOSTICS-2`

| الملف | SHA-256 |
|---|---|
| `index.html` | `fcc063cf84ab78a6ef620b9f8f5e620afc05bd1681d44dd04ae3d9ed61b64174` |
| `tests/owner-auth-integration-static.test.js` | `4b635f40eae4a681a8255b46d3a406f4925c17c20f3c451f751c452518d6d48d` |
| `docs/PART-3C-OWNER-AUTH-FLOW-DIAGNOSTICS-REPORT-AR.md` | `7a398b2a2b6a79043ac1a256aa98c2d7079476eceab34ac4ad5bc0a38121cb96` |
| `docs/NEXT-PART-3C-OWNER-AUTH-FLOW-DIAGNOSTICS-CONTINUATION-PROMPT-AR.txt` | `57f584fc5d4b23178461746b1932cd014fb79f6c9e6a8bc28861cd8d18e07ee7` |

- `npm run test:v54`: 52 PASS / 0 FAIL / 0 SKIP.
- Inline JavaScript: 37/37 `node --check` PASS.
- Browser/mobile live: NOT TESTED؛ لا تسجّل دخولًا حيًا PASS قبل أن يشغل المالك هذه الحزمة بعد التحقق من `[ASEEL build]`.
- لم تتغير Supabase DB/Auth/Edge أو الاستضافة أو APK.


## Manifest Update — PART-3C-CLOUD-OFFLINE-5S-NONBLOCKING — 29 November 2026

### Source and changes
- Source ZIP: `PART-3C-OWNER-AUTH-FLOW-DIAGNOSTICS-2-CHECKPOINT.zip` only.
- Local files changed: `index.html`, `V54_CUSTOMER_PHONE_AUTH_RUNTIME.js`, `tests/owner-auth-integration-static.test.js`, `tests/v54-integration-static.test.js`, plus README/status/roadmap/decision/report/prompt docs.
- Build marker in `index.html`: `PART-3C-CLOUD-OFFLINE-5S-NONBLOCKING`.
- Owner cloud login: one global five-second deadline covering Auth password grant, Auth user verification, owner_access lookup and SDK session adoption; request body text is read within the abort window.
- Back/Close stays enabled and aborts the running attempt. No network starts when `navigator.onLine` is false; timeout/network failure returns to the offline owner form without success.
- Offline owner mode suppresses background Auth/session restoration/owner_access/metrics/pending queue synchronization, even if the browser reports online; it invalidates any automatic cloud resume started before local login.
- Customer V54 uses one total five-second deadline from the Edge request through response-body parsing, `setSession`, and customer profile load. The remaining budget is passed between steps; optional contact email remains optional.

### Validation status
- `npm run test:v54`: **59 PASS / 0 FAIL / 0 SKIP**.
- Inline JavaScript: 37/37 `node --check` PASS. Standalone JavaScript: 11/11 `node --check` PASS.
- Deno check: NOT TESTED if Deno unavailable.
- Live Android/browser auth and customer registration: NOT TESTED; do not claim a live PASS.
- No database writes, migrations, Auth setting changes, Edge deployment, test accounts, worker rows, GitHub push, Vercel/Cloudflare deploy, or APK publish.

### Deferred work
- Worker onboarding remains deferred until final acceptance; do not create workers, Auth identities, claims, invitations, or test logins now.
- Next full plan and prompt: `docs/NEXT-PART-3D-PROFESSIONAL-COMPLETION-CONTINUATION-PROMPT-AR.txt`.
- Detailed report: `docs/PART-3C-CLOUD-OFFLINE-5S-NONBLOCKING-REPAIR-REPORT-AR.md`.

### Final file fingerprints for this source checkpoint

تم تحديث `index.html` و`V54_CUSTOMER_PHONE_AUTH_RUNTIME.js` واختبارات المرحلة والوثائق في هذه الحزمة.

| الملف | SHA-256 |
|---|---|
| `index.html` | `d14ddd199f528aa98d25e0e8fd3a4007edbfea51d723797e8669e83118bbe83a` |
| `V54_CUSTOMER_PHONE_AUTH_RUNTIME.js` | `e86b269c32afbd70fa3876011ae64fb68b956361f29c51b9ed7fa3a671e1432c` |
| `tests/owner-auth-integration-static.test.js` | `c0341d276ed59862583133b50bc47430147a225fd04eac42f9c16dd43aaea70f` |
| `tests/v54-integration-static.test.js` | `76598519228b75c1e6dfdafbdcecee99a55748d88b8bc9ab5928ab7d7ab92ceb` |
| `docs/PART-3C-CLOUD-OFFLINE-5S-NONBLOCKING-REPAIR-REPORT-AR.md` | `3f513447d4db2436857afdce440681e5dde46cab29ccb7d75c769ffa1fb85b9c` |
| `docs/NEXT-PART-3D-PROFESSIONAL-COMPLETION-CONTINUATION-PROMPT-AR.txt` | `236dec225c4c8efc809ab6b04802316320cd136df9738901f0e3f92bd25ba4f3` |

SHA-256 للأرشيف الكامل موجود في الملف الخارجي بجانب ZIP.
