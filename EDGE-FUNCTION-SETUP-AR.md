# إعداد دالة send-notification في Supabase

## قبل النشر
1. من Firebase Console افتح مشروع `almotamayezaseel-2361a`.
2. تأكد من تفعيل Firebase Cloud Messaging API (HTTP v1).
3. أنشئ Firebase service account مناسباً للإرسال، ونزّل JSON الخاص به على جهازك فقط.
4. لا ترسل JSON إلى ChatGPT ولا تضعه في HTML أو ZIP عام.

## أسرار Supabase
من Supabase Dashboard → Edge Functions → Secrets، أضف:
- `FIREBASE_SERVICE_ACCOUNT_JSON`: كامل محتوى JSON لخدمة Firebase.
- `SUPABASE_SERVICE_ROLE_KEY` (أو `SUPABASE_SECRET_KEY`): المفتاح الخادمي للمشروع.
- `SUPABASE_PUBLISHABLE_KEY` (أو `SUPABASE_ANON_KEY`): المفتاح العام.
- `ORDER_WEBHOOK_SECRET`: سلسلة عشوائية طويلة تنشئها أنت وتحفظها بسرية.

`SUPABASE_URL` غالباً متاح تلقائياً في بيئة الدوال؛ إن لم يكن، أضفه بقيمة رابط مشروعك.

## نشر Edge Function
من جهاز فيه Supabase CLI ومجلد الحزمة:

```bash
supabase login
supabase link --project-ref cvoicturjwrzqnqufjwu
supabase functions deploy send-notification
```

يجب أن يكون الملف في المسار:
`supabase/functions/send-notification/index.ts`

## ربط تنبيه الطلبات الجديدة
من Supabase Dashboard → Database → Webhooks:
- Table: `public.orders`
- Event: `INSERT`
- Method: `POST`
- URL: `https://cvoicturjwrzqnqufjwu.supabase.co/functions/v1/send-notification`
- Header: `x-order-webhook-secret: <ORDER_WEBHOOK_SECRET>`

لا تنشئ Header بقيمة مختلفة عن السر الموجود في Edge Function secrets.

## الاختبار
1. افتح التطبيق على HTTPS منشور.
2. سجّل دخول المالك بالإنترنت.
3. افتح الإشعارات وفعّلها على جهاز المالك ووافق من المتصفح.
4. تأكد من تسجيل توكن المالك في `push_tokens` مرتبطاً بـ Auth user id.
5. اضغط إرسال تجريبي من صفحة الإعلانات الخارجية.
6. بعد نجاح التجربة، أنشئ طلب اختبار وتأكد من وصول تنبيه الطلب الجديد.

لا تعتبر الإعداد مكتملاً حتى يصل إشعار حقيقي إلى هاتف المالك.
